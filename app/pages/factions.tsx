import { Link } from "@void/react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { RosterNav } from "#src/features/roster/client/components/roster-nav.tsx";
import { RosterSourceNote } from "#src/features/roster/client/components/roster-source-note.tsx";
import { memberHref } from "#src/features/roster/shared/utils/public-roster-paths.ts";
import type { Props } from "./factions.server.ts";

export default function FactionsPage({ factions, sources }: Props) {
  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[{ label: "トップ", href: "/" }, { label: "会派" }]}
      />
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">会派の一覧</h1>
        <p className="leading-relaxed">
          県議会の中で、考え方の近い議員が集まって作るまとまりを
          <GlossaryTerm term="会派" />
          といいます。どの会派にも入っていない議員は「無所属」です。
        </p>
        <RosterNav current="/factions" />
      </div>
      {!factions || !sources ? (
        <p>まだ名簿を公開していません。</p>
      ) : (
        <>
          <p className="rounded-lg border border-line bg-surface-muted p-4 leading-relaxed">
            人数と所属は、県議会のサイトの党派別議員名簿の
            <strong>{formatJapaneseDate(sources.factionAsOf)}現在</strong>
            のものです。議員の並びは、ふりがなの五十音順です。
          </p>
          {factions.map((faction, index) => (
            <section
              key={faction.name}
              aria-labelledby={`faction-${index}`}
              className="space-y-3"
            >
              <h2
                id={`faction-${index}`}
                className="flex flex-wrap items-baseline gap-x-3 text-xl font-bold"
              >
                {faction.name}
                <span className="text-base font-normal text-ink-muted">
                  {faction.shortName && faction.shortName !== faction.name
                    ? `略称: ${faction.shortName}・`
                    : ""}
                  {faction.listedCount}人
                </span>
              </h2>
              <ul className="divide-y divide-line border-y border-line">
                {faction.members.map((member) => (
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
                      {member.role && (
                        <span className="text-sm">
                          <span className="sr-only">会派の役職: </span>
                          {member.role}
                        </span>
                      )}
                    </span>
                    <span className="text-sm text-ink-muted">
                      {member.districtName}
                      <span className="sr-only">選挙区</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <RosterSourceNote sources={sources} kinds={["faction"]} />
        </>
      )}
    </div>
  );
}
