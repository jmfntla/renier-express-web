"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import {
  addressInput,
  savedAddress,
  toLocation,
  type AddressInput,
  type LocationSelection,
  type SavedAddress,
} from "@/lib/api/shipping";
import { mapsConfigured } from "@/lib/maps/loader";
import { useMember } from "@/features/auth/member-session";
import { AddressPicker } from "@/components/address/address-picker";
import { LiveMap } from "@/components/map/live-map";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Field, RequiredKey, TextAreaField } from "@/components/ui/form-controls";
import { LIMITS } from "@/lib/api/input-rules";
import { matchingSavedAddress } from "./address-recovery";
import { listPath, noteSaved, typeOfTab, type AddressTab } from "./address-notice";
import { useSavedAddresses } from "./address-list";

type Values = { label: string; personName: string; contactNumber: string; notes: string };
type Errors = Partial<Record<keyof Values | "location", string>>;
const FIELD_ORDER: (keyof Errors)[] = ["label", "location", "personName", "contactNumber", "notes"];
const FIELD_IDS: Record<keyof Errors, string> = {
  label: "address-label",
  location: "address-location",
  personName: "address-person",
  contactNumber: "address-phone",
  notes: "address-notes",
};

/** A saved address made by the mobile app has no map point yet (it saves 0, 0). */
function onMap(address: SavedAddress) {
  return address.latitude !== 0 || address.longitude !== 0;
}

/** The add or edit page for one saved address. */
export function AddressFormPage({ tab, id }: { tab: AddressTab; id?: string }) {
  const query = useSavedAddresses();
  if (!id) return <AddressForm tab={tab} />;
  if (query.isPending)
    return (
      <div className="page page-form" role="status" aria-label="Loading the address">
        <span className="skeleton skeleton-card" />
      </div>
    );
  if (query.isError)
    return (
      <div className="page page-form">
        <div className="notice notice-danger" role="alert">
          <p>{query.error.message}</p>
          <Button variant="secondary" small onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  const address = query.data.find((entry) => entry.id === id);
  if (!address)
    return (
      <div className="page page-form">
        <section className="empty-state" aria-labelledby="address-missing">
          <h1 id="address-missing" className="type-heading-2">
            This address no longer exists.
          </h1>
          <ButtonLink href={listPath(tab)} variant="secondary">
            Back to saved addresses
          </ButtonLink>
        </section>
      </div>
    );
  return (
    <AddressForm
      key={address.id}
      tab={address.addressType === "recipient" ? "recipients" : "pickup"}
      initial={address}
    />
  );
}

function AddressForm({ tab, initial }: { tab: AddressTab; initial?: SavedAddress }) {
  const member = useMember();
  const client = useQueryClient();
  const router = useRouter();
  const all = useSavedAddresses();
  const type = typeOfTab(tab);
  const pickup = type === "sender";
  const [values, setValues] = useState<Values>(() => ({
    label: initial?.label ?? "",
    // A new pickup address starts with the member's own details, as booking does.
    personName: initial ? (initial.personName ?? "") : pickup ? member.fullName : "",
    contactNumber: initial ? (initial.contactNumber ?? "") : pickup ? member.contactNumber : "",
    notes: initial?.notes ?? "",
  }));
  const [location, setLocation] = useState<LocationSelection | undefined>(() =>
    initial && onMap(initial) ? toLocation(initial) : undefined,
  );
  const [dirty, setDirty] = useState(false);
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [mapFailed, setMapFailed] = useState(!mapsConfigured());
  const lock = useRef(false);
  const sent = useRef<{ body: AddressInput; priorIds: string[] }>(undefined);
  const notice = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef("");
  const [discarding, setDiscarding] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (saving || !pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = "";
  });

  const others = (all.data ?? []).filter(
    (address) => address.addressType === type && address.id !== initial?.id,
  );
  const errors: Errors = shown ? check() : {};
  const title = initial ? `Edit ${initial.label}` : pickup ? "Add pickup address" : "Add recipient";

  function check(): Errors {
    const found: Errors = {};
    const parsed = addressInput.safeParse(body());
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        const field = key === "formattedAddress" ? "location" : key;
        if (field in FIELD_IDS && !found[field as keyof Errors])
          found[field as keyof Errors] = issue.message;
      }
    if (!location) found.location = "Choose the address.";
    const label = values.label.trim().toLowerCase();
    const taken = label && others.find((address) => address.label.trim().toLowerCase() === label);
    if (taken && !found.label)
      found.label = `You already have ${pickup ? "a pickup address" : "a recipient"} called ${taken.label}. Use another name.`;
    return found;
  }

  function body() {
    return {
      ...location,
      label: values.label,
      addressType: type,
      personName: values.personName,
      contactNumber: values.contactNumber,
      ...(values.notes.trim() ? { notes: values.notes } : {}),
      // The Default flag is not used (owner decision 3), as mobile sends it.
      isDefault: false,
    };
  }

  function change(key: keyof Values, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function done(saved: SavedAddress) {
    setDirty(false);
    noteSaved(saved.id, saved.label);
    void client.invalidateQueries({ queryKey: [member.id, "addresses"] });
    router.push(listPath(saved.addressType === "recipient" ? "recipients" : "pickup"));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    setShown(true);
    setProblem("");
    const found = check();
    const first = FIELD_ORDER.find((key) => found[key]);
    if (first) {
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    const parsed = addressInput.parse(body());
    lock.current = true;
    setSaving(true);
    let wrote = false;
    try {
      // Known before a new record is sent, so a lost response can be matched later.
      const priorIds = initial ? [] : (all.data ?? []).map((address) => address.id);
      sent.current = { body: parsed, priorIds };
      wrote = true;
      const saved = savedAddress.parse(
        await api(`/api/customer/addresses${initial ? `/${encodeURIComponent(initial.id)}` : ""}`, {
          method: initial ? "PATCH" : "POST",
          body: parsed,
        }),
      );
      done(saved);
    } catch (e) {
      const unknown = wrote && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      setUncertain(unknown);
      setProblem(
        unknown ? "We couldn't confirm whether the address was saved." : (e as Error).message,
      );
      pendingFocus.current = "address-problem";
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  async function checkSaved() {
    if (lock.current || !sent.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const fresh = savedAddress.array().parse(await api("/api/customer/addresses"));
      client.setQueryData([member.id, "addresses"], fresh);
      const match = matchingSavedAddress(
        fresh,
        sent.current.body,
        initial?.id,
        sent.current.priorIds,
      );
      if (match) {
        done(match);
        return;
      }
      setUncertain(false);
      setProblem("The address wasn't saved. Check the details and save again.");
    } catch {
      setProblem("We couldn't check. Try again when you're back online.");
    } finally {
      lock.current = false;
      setSaving(false);
      pendingFocus.current = "address-problem";
    }
  }

  const unmapped = initial && !onMap(initial) && !location;
  return (
    <div className="page address-form-page">
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <RequiredKey />
        </div>
      </div>
      <div className="address-form-layout">
        <form className="card form address-form" noValidate onSubmit={save}>
          {problem && (
            <div
              ref={notice}
              id="address-problem"
              tabIndex={-1}
              className={`notice ${uncertain ? "notice-warning" : "notice-danger"}`}
              role="alert"
            >
              <p>{problem}</p>
              {uncertain && (
                <div className="button-row">
                  <Button
                    variant="secondary"
                    small
                    busy={saving}
                    busyLabel="Checking…"
                    onClick={() => void checkSaved()}
                  >
                    Check if it was saved
                  </Button>
                  <ButtonLink href={listPath(tab)} variant="text" small>
                    Back to addresses
                  </ButtonLink>
                </div>
              )}
            </div>
          )}
          <fieldset className="plain form-section" disabled={saving || uncertain}>
            <legend className="sr-only">{title}</legend>
            <Field
              id="address-label"
              label="Label"
              markRequired
              maxLength={LIMITS.label}
              value={values.label}
              hint="Give each address its own name, like Home or Shop, so you can tell them apart when booking."
              error={errors.label}
              onChange={(event) => change("label", event.target.value)}
            />
            <AddressPicker
              id="address-location"
              leg={pickup ? "pickup" : "delivery"}
              label="Address"
              value={location}
              saved={[]}
              error={errors.location}
              hint={
                unmapped
                  ? "This address isn't on the map yet. Choose it on the map before saving."
                  : undefined
              }
              disabled={saving || uncertain}
              onChoose={(next) => {
                setLocation(next);
                setDirty(true);
                setMapFailed(!mapsConfigured());
              }}
            />
            <div className="field-row">
              <Field
                id="address-person"
                label="Contact name"
                markRequired
                autoComplete="name"
                maxLength={LIMITS.personName.max}
                value={values.personName}
                error={errors.personName}
                onChange={(event) => change("personName", event.target.value)}
              />
              <Field
                id="address-phone"
                label="Contact mobile"
                markRequired
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={13}
                value={values.contactNumber}
                hint="Format: 09XXXXXXXXX"
                error={errors.contactNumber}
                onChange={(event) => change("contactNumber", event.target.value)}
              />
            </div>
            <TextAreaField
              id="address-notes"
              label="Notes for the rider"
              optional
              rows={3}
              maxLength={LIMITS.notes}
              value={values.notes}
              error={errors.notes}
              onChange={(event) => change("notes", event.target.value)}
            />
          </fieldset>
          <div className="button-row form-actions">
            <Link
              href={listPath(tab)}
              className="button button-secondary"
              onClick={(event) => {
                if (!dirty) return;
                event.preventDefault();
                setDiscarding(true);
              }}
            >
              Cancel
            </Link>
            <Button
              type="submit"
              busy={saving && !uncertain}
              busyLabel="Saving…"
              disabled={uncertain}
            >
              Save address
            </Button>
          </div>
        </form>
        <Dialog
          open={discarding}
          onClose={() => setDiscarding(false)}
          title="Discard changes to this address?"
          initialFocus={keep}
        >
          <DialogActions>
            <Button ref={keep} variant="secondary" onClick={() => setDiscarding(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDirty(false);
                router.push(listPath(tab));
              }}
            >
              Discard
            </Button>
          </DialogActions>
        </Dialog>
        <div className="address-map-panel">
          {location && !mapFailed ? (
            <LiveMap
              key={`${location.latitude},${location.longitude}`}
              destination={{ lat: location.latitude, lng: location.longitude }}
              label="Map of the chosen address"
              className="address-map"
              onUnavailable={() => setMapFailed(true)}
            />
          ) : (
            <div className="address-map-empty">
              <p className="type-body-strong">Search or choose on the map</p>
              <p className="muted type-small">The pin appears here once you pick a place.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
