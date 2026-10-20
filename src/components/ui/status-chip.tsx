import { statusLabel, statusRole } from "@/lib/api/order-status";

// Figma "C / Status badge" (23:105): tint, a short vertical marker in the
// status colour, then the label. It sits beside its text, never above a heading.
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
