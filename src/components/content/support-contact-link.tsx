export function SupportContactLink({ name, href }: { name: string; href: string }) {
  return (
    <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
      {name}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
