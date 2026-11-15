import Image from "next/image";
import Link from "next/link";
import logoPin from "./logo-pin.png";

/**
 * The app's pin logo (renier-express mobile/assets/brand/logo_pin.png, the
 * 3x bitmap) with the wordmark in Geist ExtraBold, as the app's WordmarkLogo
 * draws it. It takes a signed-in member Home (keeping the session) and a
 * visitor to Sign in. The pin is decorative: the link carries the name.
 */
export function Logo({ href = "/member" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="Renier Express home">
      <Image src={logoPin} alt="" width={26} height={36} unoptimized priority />
      <span className="logo-wordmark" aria-hidden="true">
        Renier Express
      </span>
    </Link>
  );
}
