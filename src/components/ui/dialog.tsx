"use client";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";

/**
 * A modal dialog on the native <dialog>: the page behind is inert and Tab
 * stays inside. Focus goes to `initialFocus` (or the first control) on open
 * and back to the control that opened it on close, unless `returnFocus`
 * names a better place (for example a heading when the opener is gone).
 * While `busy`, Escape does not close it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  busy = false,
  role = "dialog",
  initialFocus,
  returnFocus,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  role?: "dialog" | "alertdialog";
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = `dialog-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      opener.current = document.activeElement as HTMLElement | null;
      element.showModal();
      const target = initialFocus?.current;
      if (target) target.focus();
    }
    if (!open && element.open) {
      element.close();
    }
  }, [open, initialFocus]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    function closed() {
      const target = returnFocus?.current ?? opener.current;
      if (target && target.isConnected) target.focus();
    }
    element.addEventListener("close", closed);
    return () => element.removeEventListener("close", closed);
  }, [returnFocus]);

  return (
    <dialog
      ref={dialog}
      className={className ? `dialog ${className}` : "dialog"}
      role={role === "alertdialog" ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? `${titleId}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="dialog-body">
        <h2 id={titleId} className="type-heading-1">
          {title}
        </h2>
        {description && <div id={`${titleId}-description`}>{description}</div>}
        {children}
      </div>
    </dialog>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="dialog-actions">{children}</div>;
}
