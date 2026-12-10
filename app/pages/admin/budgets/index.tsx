import { Link } from "@void/react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import { BudgetCreateForm } from "#src/features/budgets/client/components/budget-admin-controls.tsx";
import type { Props } from "./index.server.ts";

export default function AdminBudgetsPage({
  shell,
  budgets,
  nextFiscalYear,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="当初予算"
      description={
        <p>
          年度ごとの当初予算（一般会計）の、分野ごとの金額・主な事業・出典を入れて公開します。数字は、県の資料を見ながら手で入れます（手順は
          docs/shinshu/budget-procedure.md）。
        </p>
      }
    >
      <section aria-labelledby="budgets-heading" className="space-y-3">
        <h2 id="budgets-heading" className="text-lg font-bold">
          年度（{budgets.length}件）
        </h2>
        {budgets.length === 0 ? (
          <p>当初予算はまだありません。下の「年度を足す」から作ります。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className="py-2 pr-3">
                    年度
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    時点
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    総額
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    公開の状態
                  </th>
                  <th scope="col" className="py-2">
                    最終更新
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {budgets.map((budget) => (
                  <tr key={budget.id}>
                    <td className="py-2 pr-3">
                      <Link
                        href={`/admin/budgets/${budget.id}`}
                        className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4"
                      >
                        {budget.fiscalYearLabel}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      {budget.stageLabel}
                      {budget.asOfDate &&
                        `（${formatJapaneseDate(budget.asOfDate)}）`}
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {budget.totalLabel ?? "（未入力）"}
                    </td>
                    <td className="py-2 pr-3">
                      <PublishStatusBadge status={budget.publishStatus} />
                    </td>
                    <td className="py-2">
                      {formatJapanDateTime(budget.updatedAt, new Date(now))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="budget-new-heading"
        className="space-y-3 rounded border border-line p-4"
      >
        <h2 id="budget-new-heading" className="text-lg font-bold">
          年度を足す
        </h2>
        <p className="text-sm text-ink-muted">
          下書きを作ります。公開ページには、公開するまで出ません。
        </p>
        <BudgetCreateForm nextFiscalYear={nextFiscalYear} />
      </section>
    </AdminShell>
  );
}
