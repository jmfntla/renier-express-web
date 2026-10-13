import Link from "next/link";

export function Wordmark() {
  return (
    <Link href="/member" className="brand" aria-label="Renier Express home">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="24" r="4" />
        <circle cx="25" cy="24" r="4" />
        <path d="M12 24h5l4-14h-5m5 0 4 10M4 19h9l4 5M6 15h8M21 10V6h-4" />
      </svg>
      <span>
        Renier
        <br />
        Express
      </span>
    </Link>
  );
}
