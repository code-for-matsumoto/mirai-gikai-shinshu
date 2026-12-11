import { Link } from "@void/react";

const ITEMS = [
  { href: "/members", label: "議員" },
  { href: "/factions", label: "会派" },
  { href: "/committees", label: "委員会" },
] as const;

/** 議員・会派・委員会の一覧を行き来する案内。 */
export function RosterNav({
  current,
}: {
  current: (typeof ITEMS)[number]["href"];
}) {
  return (
    <nav aria-label="議員・会派・委員会の一覧">
      <ul className="flex flex-wrap gap-2">
        {ITEMS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.href === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 font-bold text-primary hover:border-primary aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-ink"
            >
              {item.label}の一覧
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
