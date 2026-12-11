import { Link } from "@void/react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { RosterNav } from "#src/features/roster/client/components/roster-nav.tsx";
import { RosterSourceNote } from "#src/features/roster/client/components/roster-source-note.tsx";
import { memberHref } from "#src/features/roster/shared/utils/public-roster-paths.ts";
import type { MemberLink } from "#src/features/roster/shared/utils/roster-views.ts";
import type { Props } from "./committees.server.ts";

function MemberLinks({ members }: { members: MemberLink[] }) {
  if (members.length === 0) {
    return <>なし</>;
  }
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {members.map((member) => (
        <li key={member.slug}>
          <Link
            href={memberHref(member.slug)}
            className="text-primary underline underline-offset-4"
          >
            {member.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function CommitteesPage({ groups, sources }: Props) {
  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[{ label: "トップ", href: "/" }, { label: "委員会" }]}
      />
      <div className="space-y-3">
        <h1 className="text-2xl font-bold sm:text-title">委員会の一覧</h1>
        <p className="leading-relaxed">
          議案は、本会議のほかに、分野ごとの
          <GlossaryTerm term="常任委員会" />
          でくわしく審査されます。決算などのために
          <GlossaryTerm term="特別委員会" />
          を置くこともあります。
        </p>
        <RosterNav current="/committees" />
      </div>
      {!groups || !sources ? (
        <p>まだ名簿を公開していません。</p>
      ) : (
        <>
          {groups.map((group) => (
            <section
              key={group.kind}
              aria-labelledby={`committee-group-${group.kind}`}
              className="space-y-4"
            >
              <h2
                id={`committee-group-${group.kind}`}
                className="text-xl font-bold"
              >
                {group.label}
              </h2>
              {group.committees.map((committee) => (
                <section
                  key={committee.name}
                  aria-label={committee.name}
                  className="space-y-2 rounded-2xl bg-surface p-5"
                >
                  <h3 className="flex flex-wrap items-baseline gap-x-3 font-bold">
                    {committee.name}
                    <span className="text-sm font-normal text-ink-muted">
                      定数{committee.seats}
                      {committee.vacancies > 0 &&
                        `・欠員${committee.vacancies}`}
                    </span>
                  </h3>
                  <dl className="space-y-2">
                    <div className="grid grid-cols-[6rem_1fr] gap-2">
                      <dt className="text-sm font-bold text-ink-muted">
                        委員長
                      </dt>
                      <dd>
                        <MemberLinks members={committee.chair} />
                      </dd>
                    </div>
                    <div className="grid grid-cols-[6rem_1fr] gap-2">
                      <dt className="text-sm font-bold text-ink-muted">
                        副委員長
                      </dt>
                      <dd>
                        <MemberLinks members={committee.viceChair} />
                      </dd>
                    </div>
                    <div className="grid grid-cols-[6rem_1fr] gap-2">
                      <dt className="text-sm font-bold text-ink-muted">委員</dt>
                      <dd>
                        <MemberLinks members={committee.members} />
                      </dd>
                    </div>
                  </dl>
                </section>
              ))}
            </section>
          ))}
          <RosterSourceNote sources={sources} kinds={["committee"]} />
        </>
      )}
    </div>
  );
}
