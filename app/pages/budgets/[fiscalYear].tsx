import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { BudgetLineSection } from "#src/features/budgets/client/components/budget-line-chart.tsx";
import {
  BudgetProjects,
  BudgetRelated,
  BudgetSources,
} from "#src/features/budgets/client/components/budget-page-sections.tsx";
import { formatFiscalYear } from "#src/features/budgets/shared/utils/budget-labels.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type { Props } from "./[fiscalYear].server.ts";

export default function BudgetPage({
  budget,
  expenditures,
  revenues,
  projects,
  sources,
  bills,
  session,
}: Props) {
  const title = `${budget.fiscalYearLabel}の当初予算${budget.stage === "proposed" ? "案" : ""}`;
  const previousFiscalYearLabel = formatFiscalYear(budget.fiscalYear - 1);
  const total = {
    label: budget.totalLabel,
    exactLabel: budget.totalThousandYenLabel,
    previousLabel: budget.previousTotalLabel,
    changeLabel: budget.changeLabel,
  };
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: "当初予算", href: "/budgets" },
            { label: budget.fiscalYearLabel },
          ]}
        />
        <h1 className="text-2xl font-bold sm:text-title">{title}</h1>
        <p className="rounded-xl bg-surface p-4 text-sm leading-relaxed">
          {budget.asOfText}
        </p>
      </div>

      <section aria-labelledby="budget-total" className="space-y-2">
        <h2 id="budget-total" className="text-xl font-bold">
          一般会計の総額
        </h2>
        <p>
          <span className="text-3xl font-bold tabular-nums">
            {budget.totalLabel}
          </span>
          <span className="ml-2 text-sm text-ink-muted">
            （{budget.totalExactLabel}）
          </span>
        </p>
        {budget.changeLabel && budget.previousTotalLabel && (
          <p>
            {previousFiscalYearLabel}の当初予算（{budget.previousTotalLabel}
            ）から {budget.changeLabel}
          </p>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">
          <GlossaryTerm term="当初予算" />
          は、4月から始まる1年間の、県のお金の入りと使いみちの計画です。ここでは、県の基本的な仕事に使う「一般会計」をまとめています（
          {formatJapaneseDate(budget.asOfDate)}時点）。
        </p>
        {budget.note && <p className="leading-relaxed">{budget.note}</p>}
      </section>

      <BudgetLineSection
        id="budget-expenditures"
        title="何に使うか（歳出）"
        description="県の仕事の分野ごとの金額です。金額の多い順に並べています。"
        lines={expenditures}
        fiscalYearLabel={budget.fiscalYearLabel}
        previousFiscalYearLabel={previousFiscalYearLabel}
        total={total}
      />

      <BudgetProjects projects={projects} />

      {revenues.length > 0 && (
        <BudgetLineSection
          id="budget-revenues"
          title="どこからお金が入るか（歳入）"
          description="県税・国から来るお金・県の借金（県債）など、お金の入りの内訳です。金額の多い順に並べています。"
          lines={revenues}
          fiscalYearLabel={budget.fiscalYearLabel}
          previousFiscalYearLabel={previousFiscalYearLabel}
          total={total}
        />
      )}

      <BudgetRelated bills={bills} session={session} />

      <BudgetSources budget={budget} sources={sources} />
    </div>
  );
}
