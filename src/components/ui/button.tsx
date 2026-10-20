import Link from "next/link";
import type { ComponentProps } from "react";

// Figma "C / Button" (23:83): 48px pills. One primary per view; destructive
// confirmations use danger, never the brand primary.
export type ButtonVariant = "primary" | "secondary" | "text" | "danger" | "danger-outline";

type Look = {
  variant?: ButtonVariant;
  small?: boolean;
  block?: boolean;
};

export function buttonClass({ variant = "primary", small, block }: Look, extra?: string) {
  const classes = ["button"];
  if (variant !== "primary") classes.push(`button-${variant}`);
  if (small) classes.push("button-small");
  if (block) classes.push("button-block");
  if (extra) classes.push(extra);
  return classes.join(" ");
}

export function Button({
  variant,
  small,
  block,
  className,
  type = "button",
  busy,
  busyLabel,
  children,
  disabled,
  ...props
}: ComponentProps<"button"> &
  Look & {
    /** In flight: disabled, keeps its size, and shows busyLabel when given. */
    busy?: boolean;
    busyLabel?: string;
  }) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={buttonClass({ variant, small, block }, className)}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function ButtonLink({
  variant,
  small,
  block,
  className,
  ...props
}: ComponentProps<typeof Link> & Look) {
  return <Link {...props} className={buttonClass({ variant, small, block }, className)} />;
}
