import { SiteShell } from "@/components/layout/site-shell";
import { DownloadPage } from "@/features/download/download-page";
import { latestAppRelease } from "@/lib/server/app-release";

export const metadata = { title: "Android app" };

export default async function Page() {
  const release = await latestAppRelease();
  return (
    <SiteShell>
      <DownloadPage release={release} />
    </SiteShell>
  );
}
