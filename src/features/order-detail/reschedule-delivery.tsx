"use client";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import { canReschedule, rescheduleInput } from "@/lib/api/order-actions";
import type { OrderDetail } from "@/lib/api/bookings";
import type { Capacity } from "@/lib/api/shipping";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-controls";
import { addDays, longDate, manilaToday, shortDate } from "@/lib/format";
import { pickupLineFor, suggestedDate } from "./order-story";
import { bookingPath, useOrderWrite } from "./use-order-write";

// Mobile lets members choose up to 60 days ahead; the backend sets no limit.
const LATEST_DAYS = 60;

function useCapacity(date: string, enabled: boolean) {
  const member = useMember();
  return useQuery({
    queryKey: [member.id, "capacity", date],
    queryFn: ({ signal }) => api<Capacity>(`/api/customer/ai/capacity/${date}`, { signal }),
    enabled: enabled && rescheduleInput.safeParse({ newDate: date }).success,
    staleTime: 30000,
  });
}

/**
 * Reschedule delivery (Figma screen 09): a dialog with the date prefilled to
 * the next valid day, capacity checked on every change, and the pickup
 * outcome stated before the member confirms.
 */
export function RescheduleDelivery({
  order,
  primary,
  disabled,
  openOnLoad,
  onDone,
  onProblem,
}: {
  order: OrderDetail;
  primary: boolean;
  disabled: boolean;
  openOnLoad: boolean;
  onDone: (message: string) => void;
  onProblem: (message: string) => void;
}) {
  const today = manilaToday();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => suggestedDate(order, today));
  const [initialDate, setInitialDate] = useState(date);
  useUnsavedChanges(open && date !== initialDate);
  const write = useOrderWrite(order);
  const trigger = useRef<HTMLButtonElement>(null);
  const capacity = useCapacity(date, open);
  const current = order.preferredDeliveryDate.slice(0, 10);
  const latest = addDays(today, LATEST_DAYS);
  const dateProblem =
    !rescheduleInput.safeParse({ newDate: date }).success || date < today || date > latest
      ? `Choose a date from ${longDate(today)} to ${longDate(latest)}.`
      : date === current
        ? "Choose a different date from the current one."
        : capacity.data && capacity.data.remainingCapacity < 1
          ? "Fully booked. Choose another date."
          : undefined;
  const capacityLine =
    !dateProblem && capacity.data ? `Space available on ${shortDate(date)}.` : undefined;

  function show() {
    write.setError("");
    const initial = suggestedDate(order, manilaToday());
    setInitialDate(initial);
    setDate(initial);
    setOpen(true);
  }

  // ?action=reschedule (from Home) opens the dialog once on load.
  const opened = useRef(false);
  useEffect(() => {
    if (!openOnLoad || opened.current || disabled) return;
    opened.current = true;
    trigger.current?.focus();
    show();
    // show() only reads the order and today's date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOnLoad, disabled]);

  async function confirm() {
    if (dateProblem || capacity.isPending) return;
    const chosen = date;
    const { outcome, message } = await write.run({
      verb: "rescheduled",
      allowed: (fresh) => canReschedule(fresh.currentStatus),
      send: async () => {
        const check = await api<Capacity>(`/api/customer/ai/capacity/${chosen}`);
        if (check.remainingCapacity < 1)
          throw new ClientError("Fully booked. Choose another date.", 400);
        const result = await api<OrderDetail>(`${bookingPath(order.id)}/reschedule`, {
          method: "PATCH",
          body: { newDate: chosen },
        });
        if (result.id !== order.id)
          throw new ClientError("The new date could not be confirmed.", 502);
        return result;
      },
      apply: (_fresh, result) => result,
      happened: (now) => now.preferredDeliveryDate.slice(0, 10) === chosen,
    });
    // A refusal that still allows rescheduling (for example a full date)
    // stays in the dialog; anything else closes it and is explained beside the actions.
    if (outcome === "refused" && message && !message.startsWith("This booking can no longer"))
      return;
    setOpen(false);
    if (outcome === "done") onDone(`Delivery moved to ${longDate(chosen)}.`);
    else onProblem(message);
  }

  return (
    <>
      <Button
        ref={trigger}
        variant={primary ? "primary" : "secondary"}
        disabled={disabled}
        onClick={show}
      >
        {primary ? "Choose a new date" : "Change date"}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={write.busy}
        title="Choose a new delivery date"
        description={
          <p className="muted">
            {order.referenceCode} to {order.recipientName}. Currently {longDate(current)}.{" "}
            {pickupLineFor(order, date, today)}
          </p>
        }
      >
        <form
          className="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          <Field
            id="reschedule-date"
            type="date"
            label="New delivery date"
            min={today}
            max={latest}
            value={date}
            disabled={write.busy}
            onChange={(event) => setDate(event.target.value)}
            hint={
              <>
                {longDate(date)}. Earliest {longDate(today)}.
                {capacityLine && <span className="capacity-ok"> {capacityLine}</span>}
                {capacity.isFetching && !capacity.data && " Checking space…"}
              </>
            }
            error={dateProblem ?? (write.error || undefined)}
          />
          <DialogActions>
            <Button variant="secondary" disabled={write.busy} onClick={() => setOpen(false)}>
              Keep current date
            </Button>
            <Button
              type="submit"
              busy={write.busy}
              busyLabel="Rescheduling…"
              disabled={Boolean(dateProblem)}
            >
              Move delivery to {shortDate(date)}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
