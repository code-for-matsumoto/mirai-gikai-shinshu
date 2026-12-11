import { Link } from "@void/react";
import { ArrowRight } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { BudgetSummary } from "../../server/services/public-budget-pages.ts";
import { budgetHref } from "../../shared/utils/budget-hrefs.ts";

/**
 * 当初予算の要点のカード（年度・時点・総額・前の年度との増減と、年度のページへのリンク）。
 * 当初予算の一覧・トップ・会期のページで使う。
 */
export function BudgetSummaryCard({
  summary,
  headingLevel = "h3",
}: {
  summary: BudgetSummary;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <div className="space-y-2 rounded-2xl bg-surface p-5 sm:p-6">
      <Heading className="text-lg font-bold">
        {summary.fiscalYearLabel}の当初予算
        {summary.stage === "proposed" ? "案" : ""}
      </Heading>
      <p className="text-sm text-ink-muted">
        {summary.stageLabel}・{formatJapaneseDate(summary.asOfDate)}時点
      </p>
      <p>
        一般会計の総額{" "}
        <span className="text-xl font-bold tabular-nums">
          {summary.totalLabel}
        </span>
        {summary.changeLabel && (
          <span className="block text-sm text-ink-muted sm:ml-2 sm:inline">
            前の年度から {summary.changeLabel}
          </span>
        )}
      </p>
      <p>
        <Link
          href={budgetHref(summary.fiscalYear)}
          className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
        >
          {summary.fiscalYearLabel}の当初予算を、分野ごとに見る
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </p>
    </div>
  );
}
