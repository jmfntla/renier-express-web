"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { EmailRow } from "./email-row";
import { PasswordRow } from "./password-row";

type Row = "email" | "password";

/** Sign-in and security: one of the two forms open at a time. */
export function SecurityCard() {
  const [open, setOpen] = useState<Row>();
  const [dirty, setDirty] = useState<Row>();
  const [asking, setAsking] = useState<Row>();
  const keep = useRef<HTMLButtonElement>(null);
  // Discarding remounts the row, which drops what was typed.
  const [resets, setResets] = useState({ email: 0, password: 0 });

  function request(row: Row) {
    // Opening one form closes the other; typed input is not dropped silently.
    if (dirty && dirty !== row) setAsking(row);
    else setOpen(row);
  }
  function markDirty(row: Row, value: boolean) {
    setDirty((current) => (value ? row : current === row ? undefined : current));
  }

  return (
    <section className="card profile-card" id="security" aria-labelledby="security-title">
      <h2 id="security-title" className="type-heading-2">
        Sign-in and security
      </h2>
      <EmailRow
        key={`email-${resets.email}`}
        open={open === "email"}
        onOpen={() => request("email")}
        onClose={() => setOpen(undefined)}
        onDirty={(value) => markDirty("email", value)}
      />
      <PasswordRow
        key={`password-${resets.password}`}
        open={open === "password"}
        onOpen={() => request("password")}
        onClose={() => setOpen(undefined)}
        onDirty={(value) => markDirty("password", value)}
      />
      <Dialog
        open={Boolean(asking)}
        onClose={() => setAsking(undefined)}
        title={
          dirty === "email"
            ? "Discard the email change you started?"
            : "Discard the password change you started?"
        }
        initialFocus={keep}
      >
        <DialogActions>
          <Button ref={keep} variant="secondary" onClick={() => setAsking(undefined)}>
            Keep editing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (dirty) setResets((current) => ({ ...current, [dirty]: current[dirty] + 1 }));
              setDirty(undefined);
              setOpen(asking);
              setAsking(undefined);
            }}
          >
            Discard
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
