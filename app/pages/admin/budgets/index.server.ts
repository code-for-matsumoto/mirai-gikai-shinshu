import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { createBudget } from "#src/features/budgets/server/repositories/budget-repository.ts";
import { loadAdminBudgetList } from "#src/features/budgets/server/services/admin-budget-pages.ts";
import { budgetCreateFormSchema } from "#src/features/budgets/shared/utils/budget-form.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, budgets] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    loadAdminBudgetList(db),
  ]);
  return {
    shell,
    budgets,
    // 足すときの年度の初めの値（いちばん新しい年度の次。なければ今年）。
    nextFiscalYear:
      (budgets[0]?.fiscalYear ?? new Date().getFullYear() - 1) + 1,
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 年度を足す（下書き）。同じ年度がもうあれば、欄の誤りにする。
  // 下書きは公開ページに出ないので、キャッシュは消さない。操作の記録も、公開のときに残す。
  create: defineHandler.withValidator({ body: budgetCreateFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const result = await createBudget(db, body.fiscalYear);
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      return redirectWithNotice(c, `/admin/budgets/${result.budget.id}`, {
        kind: "budget_created",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "当初予算 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
