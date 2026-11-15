import Image from "next/image";
import logoPin from "@/components/brand/logo-pin.png";

/**
 * The pin logo above the heading of Sign in and the account state pages, as
 * the app leads those screens with it (renier-express 2d1551c). Decorative:
 * the header's logo link carries the name.
 */
export function AuthPin() {
  return <Image className="auth-pin" src={logoPin} alt="" width={29} height={40} unoptimized />;
}
