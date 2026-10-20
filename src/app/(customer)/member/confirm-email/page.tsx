import { redirect } from "next/navigation";
// No email links here; the confirmation reminder lives on Profile.
export default function Page() {
  redirect("/member/profile#confirm-email");
}
