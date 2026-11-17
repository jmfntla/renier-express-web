"use client";
import { useRef, useState } from "react";
import { api, ClientError } from "@/lib/api/client";
import { canCancel } from "@/lib/api/order-actions";
import type { OrderDetail } from "@/lib/api/bookings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import type { StatusNotice } from "./status-block";
import { bookingPath, useOrderWrite } from "./use-order-write";

/**
 * Cancel booking (orders-and-booking.md §4.4): an outlined danger trigger and a modal
 * confirmation, because cancelling cannot be undone. Keep booking has focus.
 */
export function CancelBooking({
  order,
  disabled,
  onDone,
  onProblem,
}: {
  order: OrderDetail;
  disabled: boolean;
  onDone: (notice: StatusNotice) => void;
  onProblem: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const write = useOrderWrite(order);
  async function confirm() {
    const { outcome, message } = await write.run({
      verb: "cancelled",
      allowed: (fresh) => canCancel(fresh.currentStatus),
      send: async () => {
        const result = await api<{ id: string; currentStatus: string }>(
          `${bookingPath(order.id)}/cancel`,
          { method: "PATCH", body: {} },
        );
        if (result.id !== order.id || result.currentStatus !== "cancelled")
          throw new ClientError("The cancellation could not be confirmed.", 502);
        return result;
      },
      apply: (fresh) => ({
        ...fresh,
        currentStatus: "cancelled",
        history: [
          { id: "cancelled-now", toStatus: "cancelled", createdAt: new Date().toISOString() },
          ...fresh.history,
        ],
      }),
      happened: (current) => current.currentStatus === "cancelled",
    });
    // Every outcome closes the dialog; a refusal or an unknown result is
    // explained beside the actions, and the order shows its latest status.
    setOpen(false);
    if (outcome === "done") onDone({ tone: "success", title: "Booking cancelled." });
    else onProblem(message);
  }
  return (
    <>
      <Button
        variant="danger-outline"
        disabled={disabled}
        onClick={() => {
          write.setError("");
          onProblem("");
          setOpen(true);
        }}
      >
        Cancel booking
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={write.busy}
        role="alertdialog"
        title="Cancel booking?"
        initialFocus={keep}
        description={
          <p className="muted">
            Cancel {order.referenceCode} to {order.recipientName}? This can&apos;t be undone. You
            would need to book again.
          </p>
        }
      >
        <DialogActions>
          <Button
            ref={keep}
            variant="secondary"
            disabled={write.busy}
            onClick={() => setOpen(false)}
          >
            Keep booking
          </Button>
          <Button variant="danger" busy={write.busy} busyLabel="Cancelling…" onClick={confirm}>
            Cancel booking
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
