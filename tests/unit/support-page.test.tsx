// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import ContentPage from "@/app/(public)/[content]/page";

vi.mock("@/lib/server/session", () => ({
  optionalPageSession: async () => undefined,
  redirectWhileTermsPending: async () => undefined,
}));
vi.mock("@/components/layout/site-shell", () => ({
  SiteShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
afterEach(cleanup);

it("publishes only the two approved support contacts with new-tab announcements", async () => {
  render(await ContentPage({ params: Promise.resolve({ content: "contact-support" }) }));
  const section = screen.getByRole("region", { name: "Contact channels" });
  expect(within(section).getByRole("list").tagName).toBe("UL");
  expect(within(section).getAllByRole("listitem")).toHaveLength(2);
  const links = within(section).getAllByRole("link");
  expect(links.map((link) => link.textContent)).toEqual([
    "Renier Alvarez (opens in a new tab)",
    "Nette Flores (opens in a new tab)",
  ]);
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "https://www.facebook.com/renier.alvarez.1",
    "https://www.facebook.com/borjnethe",
  ]);
  for (const link of links) {
    expect(link.className).toBe("text-link");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.querySelector(".sr-only")?.textContent).toBe(" (opens in a new tab)");
  }
  expect(section.querySelector("p")).toBeNull();
  expect(screen.queryByText(/Lorem/i)).toBeNull();
});
