"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";

type Action = () => void;
type Guard = { title?: string };
type Navigation = {
  register: (id: string, guard?: Guard) => void;
  disable: (id: string, action?: Action) => void;
  confirmNavigation: (action: Action) => void;
  sessionNavigation: (action: Action) => void;
};
const NavigationContext = createContext<Navigation>({
  register: () => {},
  disable: (_id, action) => action?.(),
  confirmNavigation: (action) => action(),
  sessionNavigation: (action) => action(),
});

/** A single same-tab anchor navigation; external links use beforeunload. */
export function guardedHref(event: MouseEvent): string | undefined {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
  if (
    !anchor ||
    anchor.dataset.unsavedNavigation === "action" ||
    anchor.hasAttribute("download") ||
    (anchor.target && anchor.target !== "_self")
  )
    return;
  const url = new URL(anchor.href, location.href);
  if (url.origin !== location.origin) return;
  if (
    url.pathname === location.pathname &&
    url.search === location.search &&
    (url.hash || anchor.getAttribute("href")?.startsWith("#"))
  )
    return;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Shared by public, auth and member pages. No form values leave their component. */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const guards = useRef(new Map<string, Guard>());
  const sentinel = useRef(false);
  const consuming = useRef(false);
  const afterConsume = useRef<Action[]>([]);
  const pending = useRef<Action | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [question, setQuestion] = useState<Guard | null>(null);

  const navigation = useMemo<Navigation>(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function consume(action?: Action) {
      if (action) afterConsume.current.push(action);
      if (consuming.current) return;
      if (sentinel.current) {
        sentinel.current = false;
        consuming.current = true;
        history.back();
      } else {
        const actions = afterConsume.current.splice(0);
        actions.forEach((next) => next());
      }
    }
    function reconcile() {
      window.removeEventListener("beforeunload", beforeUnload);
      if (guards.current.size) {
        window.addEventListener("beforeunload", beforeUnload);
        if (!sentinel.current && !consuming.current) {
          // Preserve Next's tree and routing keys on both history entries.
          history.pushState({ ...history.state, renierUnsaved: true }, "", location.href);
          sentinel.current = true;
        }
      } else consume();
    }
    return {
      register(id, guard) {
        if (guard) guards.current.set(id, guard);
        else guards.current.delete(id);
        reconcile();
      },
      disable(id, action) {
        guards.current.delete(id);
        reconcile();
        consume(action);
      },
      sessionNavigation(action) {
        guards.current.clear();
        pending.current = null;
        setQuestion(null);
        reconcile();
        consume(action);
      },
      confirmNavigation(action) {
        const guard = guards.current.values().next().value;
        if (!guard) {
          consume(action);
          return;
        }
        if (pending.current) return;
        opener.current = document.activeElement as HTMLElement | null;
        pending.current = () => {
          guards.current.clear();
          reconcile();
          consume(action);
        };
        setQuestion(guard);
      },
    };
  }, []);

  useEffect(() => {
    const registered = guards.current;
    function click(event: MouseEvent) {
      if (!guards.current.size) return;
      const href = guardedHref(event);
      if (!href) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      opener.current = (event.target as Element).closest<HTMLElement>("a");
      const trigger = opener.current;
      navigation.confirmNavigation(() => router.push(href));
      opener.current = trigger;
    }
    function pop(event: PopStateEvent) {
      if (consuming.current) {
        event.stopImmediatePropagation();
        consuming.current = false;
        const actions = afterConsume.current.splice(0);
        actions.forEach((action) => action());
        // A different form may have become dirty while the entry was consumed.
        if (guards.current.size) {
          history.pushState({ ...history.state, renierUnsaved: true }, "", location.href);
          sentinel.current = true;
        }
        return;
      }
      if (!guards.current.size || !sentinel.current) return;
      event.stopImmediatePropagation();
      // Restore the same-page entry immediately, so another Back while the
      // question is open cannot escape the guard. Discard consumes it first.
      history.pushState({ ...history.state, renierUnsaved: true }, "", location.href);
      navigation.confirmNavigation(() => history.back());
    }
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop, true);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop, true);
      registered.clear();
      navigation.register("", undefined);
    };
  }, [navigation, router]);

  function stay() {
    pending.current = null;
    setQuestion(null);
    if (guards.current.size && !sentinel.current) {
      history.pushState({ ...history.state, renierUnsaved: true }, "", location.href);
      sentinel.current = true;
    }
  }

  return (
    <NavigationContext.Provider value={navigation}>
      {children}
      <Dialog
        open={question !== null}
        role="alertdialog"
        title={question?.title ?? "Discard your changes?"}
        description="What you entered on this page will be lost."
        initialFocus={keep}
        returnFocus={opener}
        onClose={stay}
      >
        <DialogActions>
          <Button ref={keep} variant="secondary" onClick={stay}>
            Keep editing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              const action = pending.current;
              pending.current = null;
              setQuestion(null);
              action?.();
            }}
          >
            Discard
          </Button>
        </DialogActions>
      </Dialog>
    </NavigationContext.Provider>
  );
}

/** Disable synchronously before a successful submit's navigation. */
export function useUnsavedChanges(isDirty: boolean, options?: Guard) {
  const navigation = useContext(NavigationContext);
  const id = useId();
  const title = options?.title;
  useLayoutEffect(() => {
    navigation.register(id, isDirty ? { title } : undefined);
    return () => navigation.register(id, undefined);
  }, [navigation, id, isDirty, title]);
  return useCallback((action?: Action) => navigation.disable(id, action), [navigation, id]);
}

export function useConfirmNavigation() {
  return useContext(NavigationContext).confirmNavigation;
}

/** Session changes must proceed even when a form has unsaved edits. */
export function useSessionNavigation() {
  return useContext(NavigationContext).sessionNavigation;
}
