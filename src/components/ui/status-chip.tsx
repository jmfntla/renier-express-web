import { statusLabel, statusRole } from "@/lib/api/order-status";

// The app's status pill (InfoPill with statusStyleFor): the status colour on
// its tint, in an 8px rounded rectangle. It sits beside its text, never above
// a heading.
export function StatusChip({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={className ? `status-chip ${className}` : "status-chip"}
      data-role={statusRole(status)}
    >
      {statusLabel(status)}
    </span>
  );
}
