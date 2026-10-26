"use client";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, ClientError } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
import type { MemberProfile } from "@/lib/api/contracts";
import { useMember } from "@/features/auth/member-session";

/**
 * One account write (PATCH /me/profile, change email, change password) with
 * the site's rule for lost responses: the form locks, nothing is resent, and
 * `check` reads the account again to see whether the change happened.
 */
export function useAccountWrite() {
  const member = useMember();
  const client = useQueryClient();
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const happened = useRef<((profile: MemberProfile) => boolean) | undefined>(undefined);

  async function run<T>(
    path: string,
    method: string,
    body: unknown,
    options: {
      /** How a fresh read shows the change happened; without it a lost response is an error. */
      matches?: (profile: MemberProfile) => boolean;
      /** Called instead when no read can tell (a password change). */
      onLost?: () => void;
    } = {},
  ): Promise<T | undefined> {
    const { matches, onLost } = options;
    if (lock.current || uncertain) return undefined;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const send = () => api<T>(`/api/customer/me/${path}`, { method, body });
      const result = path === "change-password" ? await sessionLock(send) : await send();
      await client.invalidateQueries({ queryKey: [member.id, "session"] });
      // A password change rotates only the HttpOnly cookie; refreshing here would
      // race the session broadcast that reloads other tabs.
      if (path !== "change-password") router.refresh();
      return result;
    } catch (e) {
      const lost = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      if (lost && onLost) onLost();
      else if (lost && matches) {
        happened.current = matches;
        setUncertain(true);
      } else setError((e as Error).message);
      return undefined;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  /** Reads the account again. True when the lost change is now saved. */
  async function check() {
    if (lock.current || !happened.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await client.fetchQuery({
        queryKey: [member.id, "session"],
        staleTime: 0,
        queryFn: ({ signal }) => api<{ profile: MemberProfile }>("/api/auth/session", { signal }),
      });
      if (result.profile.id !== member.id) {
        window.location.reload();
        return false;
      }
      const saved = happened.current(result.profile);
      happened.current = undefined;
      setUncertain(false);
      if (saved) router.refresh();
      else setError("Your change wasn't saved. Check the details and try again.");
      return saved;
    } catch {
      setError("We couldn't check. Try again when you're back online.");
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { run, check, busy, error, setError, uncertain };
}
