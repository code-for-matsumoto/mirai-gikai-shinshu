import { Link } from "@void/react";
import { ExternalLink } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  billHref,
  sessionHref,
} from "#src/features/bills/shared/utils/public-paths.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { petitionListHref } from "#src/features/petitions/shared/utils/petition-hrefs.ts";
import { questionNoticeListHref } from "#src/features/question-notices/shared/utils/question-notice-hrefs.ts";
import { ISSUES_URL } from "#src/lib/site.ts";
import type { BudgetPageData } from "../../server/services/public-budget-pages.ts";

/** 主な事業。区分（新しい・広げる・続ける）は文字で出す。 */
export function BudgetProjects({
  projects,
}: {
  projects: BudgetPageData["projects"];
}) {
  if (projects.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="budget-projects" className="space-y-3">
      <h2 id="budget-projects" className="text-xl font-bold">
        主な新しい事業・広げる事業
      </h2>
      <p className="leading-relaxed">
        県の資料で新しい事業・広げる事業とされているものから、暮らしに関わりの大きいものを、このサイトの運営者が選んでいます。説明は、資料をもとに運営者が短くまとめたものです。
      </p>
      <ul className="space-y-3">
        {projects.map((project) => (
          <li
            key={project.name}
            className="space-y-1 rounded-lg border border-line p-4"
          >
            <p className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-line-strong px-2 py-0.5 text-xs">
                {project.kindLabel}
              </span>
              {project.amountLabel && (
                <span className="text-sm text-ink-muted tabular-nums">
                  {project.amountLabel}
                </span>
              )}
            </p>
            <h3 className="font-bold">{project.name}</h3>
            <p className="leading-relaxed">{project.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 関係する議案と、同じ会期の発言通告・請願・陳情への案内。 */
export function BudgetRelated({
  bills,
  session,
}: {
  bills: BudgetPageData["bills"];
  session: BudgetPageData["session"];
}) {
  if (bills.length === 0 && !session) {
    return null;
  }
  return (
    <section aria-labelledby="budget-related" className="space-y-4">
      <h2 id="budget-related" className="text-xl font-bold">
        県議会での審議
      </h2>
      {session && (
        <p className="leading-relaxed">
          この
          <GlossaryTerm term="当初予算" />
          を審議する会期は、
          <Link
            href={sessionHref(session.slug)}
            className="text-primary underline underline-offset-4"
          >
            {session.name}
          </Link>
          です。予算に関わる質問や、請願・陳情も、同じ会期から見られます。
        </p>
      )}
      {bills.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-bold">関係する議案</h3>
          <ul className="divide-y divide-line border-y border-line">
            {bills.map((bill) => (
              <li key={`${bill.sessionSlug}-${bill.billSlug}`} className="py-2">
                <Link
                  href={billHref(bill.sessionSlug, bill.billSlug)}
                  className="text-primary underline underline-offset-4"
                >
                  {bill.title}
                </Link>
                <span className="block text-sm text-ink-muted">
                  {bill.sessionName} {bill.numberLabel}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {session &&
        (session.questionNoticeCount > 0 || session.petitionCount > 0) && (
          <ul className="space-y-2">
            {session.questionNoticeCount > 0 && (
              <li>
                <Link
                  href={questionNoticeListHref(session.slug)}
                  className="text-primary underline underline-offset-4"
                >
                  {session.name}の本会議での質問（発言通告）
                </Link>
              </li>
            )}
            {session.petitionCount > 0 && (
              <li>
                <Link
                  href={petitionListHref(session.slug)}
                  className="text-primary underline underline-offset-4"
                >
                  {session.name}の請願・陳情
                </Link>
              </li>
            )}
          </ul>
        )}
    </section>
  );
}

/** 出典と、いつの時点の数字か。 */
export function BudgetSources({
  budget,
  sources,
}: {
  budget: BudgetPageData["budget"];
  sources: BudgetPageData["sources"];
}) {
  return (
    <section aria-labelledby="budget-sources" className="space-y-3">
      <h2 id="budget-sources" className="text-xl font-bold">
        出典と、いつの時点の数字か
      </h2>
      <p className="leading-relaxed">{budget.asOfText}</p>
      <p className="leading-relaxed">
        金額は、長野県が公表している資料の数字（千円の単位）を写し、億円・万円にまるめて出しています。正確な金額は、表の小さな文字（千円）と、次の資料で確かめられます。
      </p>
      <ul className="space-y-2">
        {sources.map((source) => (
          <li key={source.url} className="space-y-1">
            <a
              href={source.url}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              {source.title}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            <p className="text-sm text-ink-muted">
              確かめた日: {formatJapaneseDate(source.checkedOn)}
            </p>
          </li>
        ))}
      </ul>
      {budget.updatedOn && (
        <p className="text-sm text-ink-muted">
          このページの情報の更新日: {formatJapaneseDate(budget.updatedOn)}
        </p>
      )}
      <p className="text-sm text-ink-muted">
        内容に誤りを見つけたら、
        <a
          href={ISSUES_URL}
          className="text-primary underline underline-offset-4"
        >
          GitHub の Issue
        </a>
        でお知らせください。
      </p>
    </section>
  );
}
