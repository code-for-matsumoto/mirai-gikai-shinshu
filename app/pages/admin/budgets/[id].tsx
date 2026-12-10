import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import {
  BudgetPublishControls,
  BudgetWarnings,
} from "#src/features/budgets/client/components/budget-admin-controls.tsx";
import { BudgetEditForm } from "#src/features/budgets/client/components/budget-edit-form.tsx";
import type { Props } from "./[id].server.ts";

export default function AdminBudgetPage({ shell, data, now }: Props) {
  const { budget } = data;
  const budgetLabel = `${budget.fiscalYearLabel}の当初予算`;
  return (
    <AdminShell
      shell={shell}
      title={budgetLabel}
      description={
        <p>
          最終更新 {formatJapanDateTime(budget.updatedAt, new Date(now))}
          {budget.publishedAt &&
            `・公開 ${formatJapanDateTime(budget.publishedAt, new Date(now))}`}
        </p>
      }
    >
      <p>
        <Link
          href="/admin/budgets"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          当初予算の一覧に戻る
        </Link>
      </p>

      <BudgetPublishControls
        budgetId={budget.id}
        budgetLabel={budgetLabel}
        status={budget.publishStatus}
        blockers={data.blockers}
      />

      {data.publicPath && (
        <p className="text-sm">
          <a
            href={data.publicPath}
            className="text-primary underline underline-offset-4"
          >
            公開ページを見る
          </a>
        </p>
      )}

      <BudgetWarnings warnings={data.warnings} />

      <section aria-labelledby="budget-edit-heading" className="space-y-3">
        <h2 id="budget-edit-heading" className="text-lg font-bold">
          中身
        </h2>
        <p className="text-sm text-ink-muted">
          県の資料（当初予算案の概要・総括の表）を見ながら入れます。資料の文は写さず、数字と、事業の名前と、自分たちの言葉で書いた短い説明だけを入れます。
          {budget.publishStatus === "draft" &&
            "保存しても、公開するまで公開ページには出ません。"}
        </p>
        <BudgetEditForm data={data} />
      </section>
    </AdminShell>
  );
}
