import type { ReactNode } from "react";

export type NoticeTone = "info" | "success" | "warning" | "danger" | "pending" | "neutral";

/**
 * A tinted callout with a full 1px border (never a left accent). Errors are
 * alerts; everything else is a polite status unless `live` is false.
 */
export function Notice({
  tone = "neutral",
  title,
  children,
  live = true,
  id,
  className,
  headingLevel = 2,
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
  live?: boolean;
  id?: string;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const role = !live ? undefined : tone === "danger" ? "alert" : "status";
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const classes = ["notice", tone === "neutral" ? "" : `notice-${tone}`, className ?? ""];
  return (
    <div id={id} className={classes.filter(Boolean).join(" ")} role={role}>
      {title && <Heading>{title}</Heading>}
      {children}
    </div>
  );
}
