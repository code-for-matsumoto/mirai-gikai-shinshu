import { Link } from "@void/react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { RosterNav } from "#src/features/roster/client/components/roster-nav.tsx";
import { RosterSourceNote } from "#src/features/roster/client/components/roster-source-note.tsx";
import {
  districtAnchor,
  memberHref,
} from "#src/features/roster/shared/utils/public-roster-paths.ts";
import type { Props } from "./index.server.ts";

export default function MembersPage({ districts, sources }: Props) {
  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[{ label: "トップ", href: "/" }, { label: "議員" }]}
      />
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">議員の一覧</h1>
        <p className="leading-relaxed">
          長野県議会の議員を、選挙区ごとに並べています。お住まいの市町村が入っている選挙区を選ぶと、その選挙区の議員に移ります。
        </p>
        <RosterNav current="/members" />
      </div>
      {!districts || !sources ? (
        <p>まだ名簿を公開していません。</p>
      ) : (
        <>
          {sources.termStartOn && sources.termEndOn && (
            <p className="text-sm text-ink-muted">
              いまの議員の任期: {formatJapaneseDate(sources.termStartOn)}から
              {formatJapaneseDate(sources.termEndOn)}まで
            </p>
          )}
          <nav
            aria-labelledby="district-nav-heading"
            className="space-y-2 rounded-lg border border-line bg-surface-muted p-4"
          >
            <h2 id="district-nav-heading" className="font-bold">
              選挙区から探す
            </h2>
            <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              {districts.map((district) => (
                <li key={district.slug}>
                  <a
                    href={`#${districtAnchor(district.slug)}`}
                    className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
                  >
                    {district.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {districts.map((district) => (
            <section
              key={district.slug}
              aria-labelledby={districtAnchor(district.slug)}
              className="scroll-mt-4 space-y-3"
            >
              <h2
                id={districtAnchor(district.slug)}
                className="flex flex-wrap items-baseline gap-x-3 text-xl font-bold"
              >
                {district.name}
                <span className="text-base font-normal text-ink-muted">
                  定数{district.seats}
                </span>
              </h2>
              <ul className="divide-y divide-line border-y border-line">
                {district.members.map((member) => (
                  <li
                    key={member.slug}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <Link
                        href={memberHref(member.slug)}
                        className="font-bold text-primary underline underline-offset-4"
                      >
                        {member.name}
                      </Link>
                      <span className="text-sm text-ink-muted">
                        {member.kana}
                      </span>
                    </span>
                    {member.factionLabel && (
                      <span className="text-sm text-ink-muted">
                        <span className="sr-only">会派: </span>
                        {member.factionLabel}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <RosterSourceNote sources={sources} kinds={["district", "faction"]} />
        </>
      )}
    </div>
  );
}
