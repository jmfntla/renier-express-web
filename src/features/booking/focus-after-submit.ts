// Mobile WebKit can move focus to main after submit if the target was already active.
export function focusAfterSubmit(target: HTMLElement | null | undefined) {
  if (!target) return;
  target.focus();
  const document = target.ownerDocument;
  window.setTimeout(() => {
    const active = document.activeElement;
    if (
      target.isConnected &&
      (active === document.body || active === document.getElementById("main-content"))
    ) {
      target.focus();
    }
  }, 0);
}
