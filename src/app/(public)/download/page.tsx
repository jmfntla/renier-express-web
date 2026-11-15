import { SiteShell } from "@/components/layout/site-shell";
import { DownloadPage } from "@/features/download/download-page";
import { latestAppRelease } from "@/lib/server/app-release";
import { redirectWhileTermsPending } from "@/lib/server/session";

export const metadata = { title: "Android app" };

export default async function Page() {
  await redirectWhileTermsPending();
  const release = await latestAppRelease();
  return (
    <SiteShell>
      <DownloadPage release={release} />
    </SiteShell>
  );
}
