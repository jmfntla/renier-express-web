"use client";
import { useSessionNavigation } from "@/components/layout/unsaved-changes";
import { localPushCleanup, pushLock } from "@/lib/push/browser";
import { BrowserPushProvider } from "@/features/notifications/browser-push";
import { createContext, useContext, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useRouter, usePathname } from "next/navigation";
import { api, ClientError } from "@/lib/api/client";
import { sessionOperationPending } from "@/lib/session/browser";
import type { MemberProfile } from "@/lib/api/contracts";
const SessionContext = createContext<MemberProfile | null>(null);
const SessionProblemContext = createContext(false);
/** True when the account status could not be refreshed (not a signed-out session). */
export function useSessionProblem() {
  return useContext(SessionProblemContext);
}
export function useMember() {
  const profile = useContext(SessionContext);
  if (!profile) throw new Error("Missing member session");
  return profile;
}
export function MemberSession({
  profile,
  children,
}: {
  profile: MemberProfile;
  children: React.ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15000, retry: false, refetchOnWindowFocus: true },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SessionMonitor profile={profile} client={client}>
        {children}
      </SessionMonitor>
    </QueryClientProvider>
  );
}
function SessionMonitor({
  profile,
  client,
  children,
}: {
  profile: MemberProfile;
  client: QueryClient;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const sessionNavigation = useSessionNavigation();
  const pathname = usePathname();
  const session = useQuery({
    queryKey: [profile.id, "session"],
    queryFn: ({ signal }) => api<{ profile: MemberProfile }>("/api/auth/session", { signal }),
    initialData: { profile },
    initialDataUpdatedAt: 0,
    refetchInterval: profile.registrationStatus === "pending" ? 15000 : 60000,
    refetchIntervalInBackground: false,
  });
  useEffect(() => {
    const reload = () => {
      if (sessionOperationPending()) return;
      client.clear();
      sessionNavigation(() => window.location.reload());
    };
    let channel: BroadcastChannel | undefined;
    try {
      channel = new BroadcastChannel("renier-session");
      channel.onmessage = reload;
    } catch {
      /* fallback */
    }
    const storage = (e: StorageEvent) => {
      if (e.key === "renier-session-event") reload();
    };
    window.addEventListener("storage", storage);
    const pageshow = (event: PageTransitionEvent) => {
      if (event.persisted) reload();
    };
    window.addEventListener("pageshow", pageshow);
    return () => {
      channel?.close();
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", pageshow);
    };
  }, [client, sessionNavigation]);
  useEffect(() => {
    if (session.error instanceof ClientError && [401, 403].includes(session.error.status)) {
      client.clear();
      void pushLock(() => localPushCleanup())
        .finally(() =>
          sessionNavigation(() =>
            window.location.replace(`/login?returnTo=${encodeURIComponent(pathname)}`),
          ),
        )
        .catch(() => {});
      return;
    }
    if (session.data.profile.id !== profile.id) {
      client.clear();
      sessionNavigation(() => window.location.reload());
      return;
    }
    // The page's server guard decides where an approval, a rejection or new
    // terms to accept (the terms gate) take the member.
    const changed =
      session.data.profile.registrationStatus !== profile.registrationStatus ||
      session.data.profile.termsAcceptanceRequired !== profile.termsAcceptanceRequired;
    if (changed) router.refresh();
  }, [
    session.error,
    session.data,
    profile.id,
    profile.registrationStatus,
    profile.termsAcceptanceRequired,
    client,
    pathname,
    router,
    sessionNavigation,
  ]);
  const problem =
    Boolean(session.error) &&
    !(session.error instanceof ClientError && [401, 403].includes(session.error.status));
  return (
    <SessionContext value={session.data.profile}>
      <SessionProblemContext value={problem}>
        <BrowserPushProvider key={session.data.profile.id} profileId={session.data.profile.id}>
          {children}
        </BrowserPushProvider>
      </SessionProblemContext>
    </SessionContext>
  );
}
