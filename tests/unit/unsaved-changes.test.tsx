// @vitest-environment jsdom
import Link from "next/link";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  UnsavedChangesProvider,
  useUnsavedChanges,
  useConfirmNavigation,
  useSessionNavigation,
  guardedHref,
} from "@/components/layout/unsaved-changes";
const push = vi.fn();
const router = { push };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
function Form({ dirty = true }: { dirty?: boolean }) {
  const disable = useUnsavedChanges(dirty);
  const confirm = useConfirmNavigation();
  const session = useSessionNavigation();
  return (
    <>
      <Link href="/orders">Orders</Link>
      <button onClick={() => disable(() => push("/saved"))}>Save</button>
      <button onClick={() => session(() => push("/session"))}>Session</button>
      <button onClick={() => confirm(() => push("/action"))}>Action</button>
    </>
  );
}
function mount(dirty = true) {
  return render(
    <UnsavedChangesProvider>
      <Form dirty={dirty} />
    </UnsavedChangesProvider>,
  );
}
function unload() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
beforeEach(() => {
  push.mockReset();
  history.replaceState({ __NA: true, tree: "preserved" }, "", "/form");
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(async () => {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 20));
});
it("only registers beforeunload while dirty, including restoration and success", async () => {
  const view = mount(false);
  expect(unload()).toBe(false);
  view.rerender(
    <UnsavedChangesProvider>
      <Form dirty />
    </UnsavedChangesProvider>,
  );
  expect(unload()).toBe(true);
  expect(history.state.tree).toBe("preserved");
  fireEvent.click(screen.getByText("Save"));
  expect(unload()).toBe(false);
  await waitFor(() => expect(push).toHaveBeenCalledWith("/saved"));
});
it("intercepts anchors and actions; cancellation restores focus and discard continues", async () => {
  mount();
  const link = screen.getByText("Orders");
  fireEvent.click(link);
  expect(screen.getByRole("alertdialog").textContent).toContain("Discard your changes?");
  expect(document.activeElement).toBe(screen.getByText("Keep editing"));
  fireEvent.click(screen.getByText("Keep editing"));
  expect(document.activeElement).toBe(link);
  expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Action"));
  fireEvent.click(screen.getByText("Discard"));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/action"));
  expect(unload()).toBe(false);
});
it("clean forms execute actions immediately and becoming clean consumes the history entry", async () => {
  const view = mount();
  view.rerender(
    <UnsavedChangesProvider>
      <Form dirty={false} />
    </UnsavedChangesProvider>,
  );
  expect(unload()).toBe(false);
  await waitFor(() => expect(history.state.renierUnsaved).toBeUndefined());
  fireEvent.click(screen.getByText("Action"));
  expect(push).toHaveBeenCalledWith("/action");
});
it("Back can be cancelled, then discarded without losing Next history state", async () => {
  history.pushState({ __NA: true, tree: "form" }, "", "/form");
  mount();
  act(() => history.back());
  await screen.findByRole("alertdialog");
  fireEvent.click(screen.getByText("Keep editing"));
  expect(history.state.renierUnsaved).toBe(true);
  act(() => history.back());
  await waitFor(() => expect(screen.getByRole("alertdialog")).toBeTruthy());
  fireEvent.click(screen.getByText("Discard"));
  await waitFor(() => expect(unload()).toBe(false));
});
it.each([
  ["/other", {}, "/other"],
  ["https://external.invalid/page", {}, undefined],
  ["#section", {}, undefined],
  ["/form#section", {}, undefined],
  ["/other#section", {}, "/other#section"],
  ["/other", { ctrlKey: true }, undefined],
  ["/other", { metaKey: true }, undefined],
  ["/other", { shiftKey: true }, undefined],
  ["/other", { altKey: true }, undefined],
  ["/other", { button: 1 }, undefined],
])("anchor rules for %s %j", (href, init, expected) => {
  const anchor = document.createElement("a");
  anchor.href = href;
  const event = new MouseEvent("click", { bubbles: true, ...init });
  anchor.addEventListener("click", (click) => {
    expect(guardedHref(click)).toBe(expected);
  });
  anchor.dispatchEvent(event);
});
it.each(["_blank", "named"])("ignores target %s and downloads", (target) => {
  const anchor = document.createElement("a");
  anchor.href = "/other";
  anchor.target = target;
  anchor.addEventListener("click", (event) => expect(guardedHref(event)).toBeUndefined());
  anchor.dispatchEvent(new MouseEvent("click"));
  anchor.target = "";
  anchor.download = "file";
  anchor.dispatchEvent(new MouseEvent("click"));
});

it("Escape keeps editing and an unmounted form removes unload handling", async () => {
  const view = mount();
  const link = screen.getByText("Orders");
  fireEvent.click(link);
  const dialog = screen.getByRole("alertdialog");
  fireEvent(dialog, new Event("cancel", { bubbles: false, cancelable: true }));
  expect(dialog.hasAttribute("open")).toBe(false);
  expect(document.activeElement).toBe(link);
  expect(unload()).toBe(true);
  view.unmount();
  expect(unload()).toBe(false);
  await waitFor(() => expect(history.state.renierUnsaved).toBeUndefined());
});
it("a second Back while the question is open cannot bypass the guard", async () => {
  mount();
  act(() => history.back());
  await screen.findByRole("alertdialog");
  act(() => history.back());
  await waitFor(() => expect(history.state.renierUnsaved).toBe(true));
  expect(unload()).toBe(true);
  expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Keep editing"));
});

it("session navigation clears dirty guards and an open discard question before continuing", async () => {
  mount();
  fireEvent.click(screen.getByText("Orders"));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByText("Session"));
  expect(unload()).toBe(false);
  await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/session"));
  expect(history.state.renierUnsaved).toBeUndefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
