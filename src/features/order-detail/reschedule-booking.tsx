"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useShippingSettings } from "@/components/address/location-picker-dialog";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import type { OrderDetail } from "@/lib/api/bookings";
import type { Capacity } from "@/lib/api/shipping";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Field, FormMessage } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { longDate, manilaToday, shortDate } from "@/lib/format";
import {
  currentDates,
  isDateKey,
  legEditability,
  lockedMessage,
  rescheduleLimits,
  reschedulePayload,
  rescheduleProblems,
  type Leg,
  type RescheduleDraft,
} from "./leg-editing";
import type { StatusNotice } from "./status-block";
import { bookingPath, useOrderWrite } from "./use-order-write";

const fullyBooked = "Fully booked. Choose another date.";

function useCapacity(date: string, enabled: boolean) {
  const member = useMember();
  return useQuery({
    queryKey: [member.id, "capacity", date],
    queryFn: ({ signal }) => api<Capacity>(`/api/customer/ai/capacity/${date}`, { signal }),
    enabled: enabled && isDateKey(date),
    staleTime: 30000,
  });
}

/** A locked leg: its date as text and why it can't change, never a control. */
function LockedDate({ order, leg, date }: { order: OrderDetail; leg: Leg; date: string }) {
  const message = lockedMessage(legEditability(order, leg), leg);
  return (
    <div className="leg-locked">
      <Icon name="lock" size={20} />
      <div>
        <p className="type-small-strong">{leg === "pickup" ? "Pickup date" : "Delivery date"}</p>
        <p>{longDate(date)}</p>
        {message && <p className="muted type-small">{message}</p>}
      </div>
    </div>
  );
}

/**
 * Reschedule (booking_reschedule_sheet.dart): a new pickup date, delivery
 * date, or both, each only while its leg is open. Only the dates that changed
 * are sent, as pickupDate and/or deliveryDate.
 */
export function RescheduleBooking({
  order,
  disabled,
  openOnLoad,
  onDone,
  onProblem,
}: {
  order: OrderDetail;
  disabled: boolean;
  openOnLoad: boolean;
  onDone: (notice: StatusNotice) => void;
  onProblem: (message: string) => void;
}) {
  const today = manilaToday();
  const current = currentDates(order);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RescheduleDraft>(current);
  const settings = useShippingSettings();
  const write = useOrderWrite(order);
  const trigger = useRef<HTMLButtonElement>(null);
  const payload = reschedulePayload(order, draft);
  const changed = Object.keys(payload).length > 0;
  useUnsavedChanges(open && changed);
  const deliveryMoved = payload.deliveryDate !== undefined;
  const capacity = useCapacity(draft.deliveryDate, open && deliveryMoved);
  const problems = rescheduleProblems(order, draft, today, settings.data);
  const full =
    deliveryMoved && !problems.delivery && capacity.data && capacity.data.remainingCapacity < 1;
  const deliveryProblem = problems.delivery ?? (full ? fullyBooked : undefined);
  const blocked = Boolean(problems.pickup || deliveryProblem || problems.order);
  const spaceLine =
    deliveryMoved && !deliveryProblem && capacity.data
      ? `Space available on ${shortDate(draft.deliveryDate)}.`
      : undefined;

  function show() {
    write.setError("");
    setDraft(currentDates(order));
    setOpen(true);
  }

  // ?action=reschedule (from Home) opens the dialog once on load.
  const opened = useRef(false);
  useEffect(() => {
    if (!openOnLoad || opened.current || disabled) return;
    opened.current = true;
    trigger.current?.focus();
    show();
    // show() only reads the order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOnLoad, disabled]);

  function set(key: keyof RescheduleDraft, value: string) {
    write.setError("");
    setDraft((before) => ({ ...before, [key]: value }));
  }

  async function confirm() {
    if (!changed || blocked || (deliveryMoved && capacity.isPending)) return;
    const body = payload;
    const legs = (["pickup", "delivery"] as const).filter((leg) =>
      leg === "pickup" ? body.pickupDate !== undefined : body.deliveryDate !== undefined,
    );
    const result = await write.run({
      verb: "rescheduled",
      allowed: (fresh) => legs.every((leg) => !legEditability(fresh, leg).locked),
      refusal: (fresh) => {
        const locked = legs.find((leg) => legEditability(fresh, leg).locked);
        return locked && lockedMessage(legEditability(fresh, locked), locked);
      },
      send: async () => {
        if (body.deliveryDate) {
          const check = await api<Capacity>(`/api/customer/ai/capacity/${body.deliveryDate}`);
          if (check.remainingCapacity < 1) throw new ClientError(fullyBooked, 400);
        }
        const updated = await api<OrderDetail>(`${bookingPath(order.id)}/reschedule`, {
          method: "PATCH",
          body,
        });
        if (updated.id !== order.id)
          throw new ClientError("The new dates could not be confirmed.", 502);
        return updated;
      },
      apply: (_fresh, updated) => updated,
      happened: (now) => {
        const dates = currentDates(now);
        const pickupDone = !body.pickupDate || dates.pickupDate === body.pickupDate;
        const deliveryDone = !body.deliveryDate || dates.deliveryDate === body.deliveryDate;
        return pickupDone && deliveryDone;
      },
    });
    // A refusal from the backend (a full date, a cutoff) stays in the dialog
    // so the member can choose again; anything else closes it and is
    // explained beside the actions.
    if (result.outcome === "refused" && !result.stale) return;
    setOpen(false);
    if (result.outcome !== "done") {
      onProblem(result.message);
      return;
    }
    const dates = { ...current, ...body };
    onDone({
      tone: "success",
      title: "Booking rescheduled.",
      text: `Pickup on ${longDate(dates.pickupDate)}. Delivery on ${longDate(dates.deliveryDate)}.`,
    });
  }

  function dateField(leg: Leg) {
    const key = leg === "pickup" ? "pickupDate" : "deliveryDate";
    if (legEditability(order, leg).locked)
      return <LockedDate order={order} leg={leg} date={draft[key]} />;
    const limits = rescheduleLimits(
      current[key],
      leg,
      today,
      settings.data?.earliestBookablePickupDate,
    );
    const problem = leg === "pickup" ? problems.pickup : deliveryProblem;
    const moved = draft[key] !== current[key];
    return (
      <Field
        id={`reschedule-${leg}`}
        type="date"
        label={leg === "pickup" ? "Pickup date" : "Delivery date"}
        min={limits.earliest}
        max={limits.latest}
        value={draft[key]}
        disabled={write.busy}
        onChange={(event) => set(key, event.target.value)}
        hint={
          <>
            {moved && isDateKey(draft[key])
              ? `${longDate(draft[key])}. Currently ${longDate(current[key])}.`
              : `Currently ${longDate(current[key])}.`}{" "}
            Earliest {longDate(limits.earliest)}.
            {leg === "delivery" && spaceLine && <span className="capacity-ok"> {spaceLine}</span>}
            {leg === "delivery" && deliveryMoved && capacity.isFetching && !capacity.data
              ? " Checking space…"
              : ""}
          </>
        }
        error={problem}
      />
    );
  }

  return (
    <>
      <Button ref={trigger} disabled={disabled} onClick={show}>
        <Icon name="calendar" size={20} />
        Reschedule
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={write.busy}
        title="Reschedule"
        description={
          <p className="muted">
            {order.referenceCode} to {order.recipientName}. Choose a new pickup date, delivery date,
            or both.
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
          {dateField("pickup")}
          {dateField("delivery")}
          {problems.order && (
            <p className="field-error" role="alert">
              {problems.order}
            </p>
          )}
          {write.error && <FormMessage>{write.error}</FormMessage>}
          <DialogActions>
            <Button variant="secondary" disabled={write.busy} onClick={() => setOpen(false)}>
              Keep current dates
            </Button>
            <Button
              type="submit"
              busy={write.busy}
              busyLabel="Rescheduling…"
              disabled={!changed || blocked}
            >
              Reschedule
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
