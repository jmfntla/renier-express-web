import Image from "next/image";
import Link from "next/link";
import appIcon from "./app-icon.png";

/**
 * The app icon with the wordmark in Figtree Bold. It takes a signed-in member
 * Home (keeping the session) and a visitor to Sign in.
 */
export function Logo({ href = "/member" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="Renier Express home">
      <Image src={appIcon} alt="" width={34} height={34} unoptimized priority />
      <span className="logo-wordmark" aria-hidden="true">
        Renier Express
      </span>
    </Link>
  );
}
