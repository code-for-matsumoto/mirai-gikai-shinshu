import { Link } from "@void/react";
import { ExternalLink } from "lucide-react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { SessionStatusTag } from "#src/features/assembly-sessions/client/components/session-status-tag.tsx";
import { formatSessionPeriod } from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { BillList } from "#src/features/bills/client/components/bill-list.tsx";
import { BillListFilterNav } from "#src/features/bills/client/components/bill-list-filter.tsx";
import { BILL_LIST_ANCHOR } from "#src/features/bills/shared/utils/public-paths.ts";
import { BudgetSummaryCard } from "#src/features/budgets/client/components/budget-summary-card.tsx";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { petitionListHref } from "#src/features/petitions/shared/utils/petition-hrefs.ts";
import { questionNoticeListHref } from "#src/features/question-notices/shared/utils/question-notice-hrefs.ts";
import type { Props } from "./index.server.ts";

export default function SessionPage({
  session,
  filter,
  facets,
  shownCount,
  groups,
  petitionCount,
  questionNoticeCount,
  budget,
}: Props) {
  const period = formatSessionPeriod(session);
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: "定例会・臨時会", href: "/sessions" },
            { label: session.name },
          ]}
        />
        <div className="space-y-3 rounded-3xl bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-2xl font-bold sm:text-title">{session.name}</h1>
            <SessionStatusTag status={session.status} />
          </div>
          <p className="text-ink-muted">
            {[session.numberLabel, period && `会期 ${period}`]
              .filter(Boolean)
              .join("　")}
          </p>
          <p className="text-sm">
            <a
              href={session.sourceUrl}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトで、この会期の日程と資料を見る
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </p>
        </div>
      </div>

      {budget && (
        <section aria-labelledby="budget-heading" className="space-y-3">
          <h2 id="budget-heading" className="text-xl font-bold">
            当初予算
          </h2>
          <p className="leading-relaxed">
            この会期では、
            <GlossaryTerm term="当初予算" />
            を審議します。何にいくら使うのかを、分野ごとにまとめています。
          </p>
          <BudgetSummaryCard summary={budget} />
        </section>
      )}

      <section
        id={BILL_LIST_ANCHOR}
        aria-labelledby="bill-list-heading"
        className="scroll-mt-4 space-y-4"
      >
        <h2 id="bill-list-heading" className="text-xl font-bold">
          議案の一覧
        </h2>
        {session.billCount === 0 ? (
          <p>この会期の議案は、まだ載せていません。</p>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-ink-muted">
              県議会のサイトと同じ番号の順に並べています。件名を選ぶと、提出者や審議の流れを見られます。
            </p>
            <BillListFilterNav
              sessionSlug={session.slug}
              filter={filter}
              facets={facets}
              totalCount={session.billCount}
              shownCount={shownCount}
            />
            {shownCount === 0 ? (
              <p>この条件に合う議案はありません。</p>
            ) : (
              <BillList sessionSlug={session.slug} groups={groups} />
            )}
          </>
        )}
      </section>

      {questionNoticeCount > 0 && (
        <section
          aria-labelledby="questions-heading"
          className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <h2 id="questions-heading" className="text-xl font-bold">
            本会議での質問（発言通告）
          </h2>
          <p className="leading-relaxed">
            この会期の本会議で
            <GlossaryTerm term="代表質問" />・<GlossaryTerm term="一般質問" />
            をする議員は{questionNoticeCount}
            人です。だれが、いつ、何を質問するかを、
            <GlossaryTerm term="発言通告" />
            から日ごとにまとめています。
          </p>
          <p>
            <Link
              href={questionNoticeListHref(session.slug)}
              className="font-bold text-primary underline underline-offset-4"
            >
              {session.name}の発言通告を見る
            </Link>
          </p>
        </section>
      )}

      {petitionCount > 0 && (
        <section
          aria-labelledby="petitions-heading"
          className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <h2 id="petitions-heading" className="text-xl font-bold">
            請願・陳情
          </h2>
          <p className="leading-relaxed">
            この会期に
            <GlossaryTerm term="付託" />
            された
            <GlossaryTerm term="請願" />・<GlossaryTerm term="陳情" />は
            {petitionCount}件です。
          </p>
          <p>
            <Link
              href={petitionListHref(session.slug)}
              className="font-bold text-primary underline underline-offset-4"
            >
              {session.name}の請願・陳情の一覧を見る
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
