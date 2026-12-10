import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { RosterSourceNote } from "#src/features/roster/client/components/roster-source-note.tsx";
import { districtHref } from "#src/features/roster/shared/utils/public-roster-paths.ts";
import type { Props } from "./[memberSlug].server.ts";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3 sm:grid-cols-[9rem_1fr]">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default function MemberPage({ member, history, sources }: Props) {
  return (
    <article className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: "議員", href: "/members" },
            { label: member.name },
          ]}
        />
        <div className="space-y-1">
          <p className="text-sm text-ink-muted">長野県議会議員</p>
          <h1 className="text-2xl font-bold">{member.name}</h1>
          <p className="text-ink-muted">{member.kana}</p>
        </div>
      </div>

      <section aria-labelledby="member-facts" className="space-y-2">
        <h2 id="member-facts" className="text-xl font-bold">
          所属
        </h2>
        <dl className="divide-y divide-line border-y border-line">
          <Fact label="選挙区">
            <Link
              href={districtHref(member.district.slug)}
              className="text-primary underline underline-offset-4"
            >
              {member.district.name}
            </Link>
          </Fact>
          <Fact label="会派">
            {member.faction ? (
              <>
                {member.faction.name}
                {member.faction.role && (
                  <span className="ml-2 text-sm text-ink-muted">
                    （{member.faction.role}）
                  </span>
                )}
                <span className="block text-sm text-ink-muted">
                  {formatJapaneseDate(sources.factionAsOf)}現在
                </span>
              </>
            ) : (
              "名簿で確かめられませんでした"
            )}
          </Fact>
          <Fact label="委員会">
            {member.committees.length === 0 ? (
              "名簿に所属の記載はありません"
            ) : (
              <ul className="space-y-1">
                {member.committees.map((committee) => (
                  <li key={committee.name}>
                    {committee.name}
                    <span className="ml-2 text-sm text-ink-muted">
                      {committee.roleLabel}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Fact>
        </dl>
        <p className="text-sm leading-relaxed text-ink-muted">
          このページには、県議会のサイトの名簿に載っている所属と役職だけを載せています。
          <GlossaryTerm term="会派" />
          や
          <GlossaryTerm term="委員会" />
          の意味は、用語集で説明しています。
        </p>
      </section>

      {history.length > 0 && (
        <section aria-labelledby="member-history" className="space-y-3">
          <h2 id="member-history" className="text-xl font-bold">
            会派の所属の記録
          </h2>
          <p className="text-sm leading-relaxed text-ink-muted">
            このサイトで公開した名簿の時点ごとの所属です。所属が変わった正確な日は、名簿からは分かりません。
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {history.map((entry) => (
              <li
                key={`${entry.firstAsOf}-${entry.factionName}`}
                className="flex flex-wrap justify-between gap-x-4 py-2"
              >
                <span>{entry.factionName ?? "確かめられず"}</span>
                <span className="text-sm text-ink-muted">
                  {entry.firstAsOf === entry.lastAsOf
                    ? `${formatJapaneseDate(entry.firstAsOf)}現在の名簿`
                    : `${formatJapaneseDate(entry.firstAsOf)}現在から${formatJapaneseDate(entry.lastAsOf)}現在までの名簿`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RosterSourceNote
        sources={sources}
        kinds={["district", "faction", "committee"]}
        extraLink={
          member.profileUrl
            ? {
                href: member.profileUrl,
                label: "県議会のサイトの、この議員の紹介のページ",
              }
            : undefined
        }
      />

      <p>
        <Link
          href="/members"
          className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          議員の一覧へ
        </Link>
      </p>
    </article>
  );
}
