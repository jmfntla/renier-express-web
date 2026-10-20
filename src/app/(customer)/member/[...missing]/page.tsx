import { notFound } from "next/navigation";

// An unmatched /member/* URL renders the missing page inside the member layout,
// so the navbar, bell and account menu stay.
export default function MissingMemberPage() {
  notFound();
}
