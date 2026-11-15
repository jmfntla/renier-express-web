"use client";
import { useState } from "react";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { api, ClientError } from "@/lib/api/client";
import type { OrderDetail } from "@/lib/api/bookings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Field, FormMessage } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { mobileNumber } from "@/lib/format";
import {
  contactChanges,
  contactFields,
  contactValues,
  legEditability,
  lockedMessage,
  type ContactField,
  type ContactValues,
  type Leg,
} from "./leg-editing";
import type { StatusNotice } from "./status-block";
import { bookingPath, useOrderWrite } from "./use-order-write";

const labels = { name: "Name", number: "Mobile number" } as const;

/**
 * Edit contact details (booking_contacts_sheet.dart): the pickup and delivery
 * contact name and number, each leg editable only while it is open. Only the
 * fields that changed are sent to PATCH /bookings/:id/contacts.
 */
export function EditContacts({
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
  const [draft, setDraft] = useState<ContactValues>(() => contactValues(order));
  const [checked, setChecked] = useState(false);
  const write = useOrderWrite(order);
  const { body, errors } = contactChanges(order, draft);
  const changed = Object.keys(body).length + Object.keys(errors).length > 0;
  useUnsavedChanges(open && changed);

  function show() {
    write.setError("");
    setChecked(false);
    setDraft(contactValues(order));
    setOpen(true);
  }

  function set(field: ContactField, value: string) {
    write.setError("");
    setDraft((before) => ({ ...before, [field]: value }));
  }

  async function save() {
    setChecked(true);
    if (Object.keys(errors).length) {
      const first = contactFields.find(({ field }) => errors[field]);
      if (first) document.getElementById(`contact-${first.field}`)?.focus();
      return;
    }
    if (!Object.keys(body).length) return;
    const sent = body;
    const legs = (["pickup", "delivery"] as const).filter((leg) =>
      contactFields.some(({ field, leg: owner }) => owner === leg && sent[field] !== undefined),
    );
    const result = await write.run({
      verb: "changed",
      allowed: (fresh) => legs.every((leg) => !legEditability(fresh, leg).locked),
      refusal: (fresh) => {
        const locked = legs.find((leg) => legEditability(fresh, leg).locked);
        return locked && lockedMessage(legEditability(fresh, locked), locked);
      },
      send: async () => {
        const updated = await api<OrderDetail>(`${bookingPath(order.id)}/contacts`, {
          method: "PATCH",
          body: sent,
        });
        if (updated.id !== order.id)
          throw new ClientError("The contact details could not be confirmed.", 502);
        return updated;
      },
      apply: (_fresh, updated) => updated,
      happened: (now) => {
        const values = contactValues(now);
        return Object.entries(sent).every(
          ([field, value]) => values[field as ContactField] === value,
        );
      },
    });
    if (result.outcome === "refused" && !result.stale) return;
    setOpen(false);
    if (result.outcome === "done") onDone({ tone: "success", title: "Contact details updated." });
    else onProblem(result.message);
  }

  function legSection(leg: Leg) {
    const editability = legEditability(order, leg);
    const message = lockedMessage(editability, leg);
    const fields = contactFields.filter((item) => item.leg === leg);
    const title = leg === "pickup" ? "Pickup" : "Delivery";
    if (editability.locked) {
      const original = contactValues(order);
      return (
        <section className="form-section" aria-labelledby={`contacts-${leg}`}>
          <h3 id={`contacts-${leg}`} className="type-heading-2">
            {title}
          </h3>
          <div className="leg-locked">
            <Icon name="lock" size={20} />
            <div>
              <p>
                {[
                  original[fields[0]!.field],
                  original[fields[1]!.field] && mobileNumber(original[fields[1]!.field]),
                ]
                  .filter(Boolean)
                  .join(" · ") || "No contact saved"}
              </p>
              {message && <p className="muted type-small">{message}</p>}
            </div>
          </div>
        </section>
      );
    }
    return (
      <fieldset className="form-section plain">
        <legend className="type-heading-2">{title}</legend>
        {fields.map(({ field, kind }) => (
          <Field
            key={field}
            id={`contact-${field}`}
            label={labels[kind]}
            value={draft[field]}
            disabled={write.busy}
            autoComplete="off"
            inputMode={kind === "number" ? "tel" : undefined}
            maxLength={kind === "name" ? 100 : 16}
            hint={kind === "number" ? "Format: 09XXXXXXXXX" : undefined}
            onChange={(event) => set(field, event.target.value)}
            error={checked ? errors[field] : undefined}
          />
        ))}
      </fieldset>
    );
  }

  return (
    <>
      <Button variant="secondary" disabled={disabled} onClick={show}>
        <Icon name="edit" size={20} />
        Edit contact details
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={write.busy}
        title="Edit contact details"
        description={
          <p className="muted">
            {order.referenceCode} to {order.recipientName}. Change the contact for the pickup, the
            delivery, or both.
          </p>
        }
      >
        <form
          className="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          {legSection("pickup")}
          {legSection("delivery")}
          {write.error && <FormMessage>{write.error}</FormMessage>}
          <DialogActions>
            <Button variant="secondary" disabled={write.busy} onClick={() => setOpen(false)}>
              Keep current details
            </Button>
            <Button type="submit" busy={write.busy} busyLabel="Saving…" disabled={!changed}>
              Save changes
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
