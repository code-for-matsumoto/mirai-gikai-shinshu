import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { BudgetSummaryCard } from "#src/features/budgets/client/components/budget-summary-card.tsx";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type { Props } from "./index.server.ts";

export default function BudgetsPage({ budgets }: Props) {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "トップ", href: "/" }, { label: "当初予算" }]}
        />
        <h1 className="text-2xl font-bold sm:text-title">当初予算</h1>
        <p className="leading-relaxed">
          長野県の
          <GlossaryTerm term="当初予算" />
          （一般会計）を、年度ごとに、何にいくら使うのかが分かる形でまとめています。数字は、県が公表している資料から写したものです。年度のページに、出典と、いつの時点の数字かを書いています。
        </p>
      </div>
      {budgets.length === 0 ? (
        <p>当初予算の情報を準備しています。</p>
      ) : (
        <ul className="space-y-4">
          {budgets.map((summary) => (
            <li key={summary.fiscalYear}>
              <BudgetSummaryCard summary={summary} headingLevel="h2" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
