import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { findAssemblySessionById } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { BUDGET_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_INCOMPLETE_MESSAGE,
  checklistFieldSchema,
  hasCheckedAll,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  type BudgetDetail,
  findBudgetDetailForAdmin,
  publishBudget,
  saveBudgetContent,
  unpublishBudget,
} from "#src/features/budgets/server/repositories/budget-repository.ts";
import { loadAdminBudgetEdit } from "#src/features/budgets/server/services/admin-budget-pages.ts";
import { budgetAuditEntry } from "#src/features/budgets/shared/utils/budget-audit-entries.ts";
import {
  findBudgetPublishBlockerFields,
  findBudgetPublishBlockers,
  toBudgetForCheck,
} from "#src/features/budgets/shared/utils/budget-checks.ts";
import { budgetEditFormSchema } from "#src/features/budgets/shared/utils/budget-form.ts";
import { getPublicPathsForBudget } from "#src/features/budgets/shared/utils/public-budget-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function budgetIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/budgets/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

async function findCurrent(c: { req: { param: () => unknown } }) {
  const budgetId = budgetIdOf(c);
  return budgetId === null ? null : findBudgetDetailForAdmin(db, budgetId);
}

/**
 * 公開ページのキャッシュを消す（トップ・当初予算の一覧・年度のページ・結びつけた会期のページ）。
 * 会期を付け替えたときは、前と新しい会期の両方を消す。
 */
async function purgeBudgetPages(
  fiscalYear: number,
  sessionIds: (number | null)[]
): Promise<void> {
  const ids = [
    ...new Set(sessionIds.filter((id): id is number => id !== null)),
  ];
  const sessions = (
    await Promise.all(ids.map((id) => findAssemblySessionById(db, id)))
  ).filter((session) => session !== null);
  await purgeCache({
    paths: getPublicPathsForBudget({ fiscalYear, sessions }),
  });
}

function toForCheck(detail: BudgetDetail) {
  return {
    totalThousandYen: detail.budget.totalThousandYen,
    previousTotalThousandYen: detail.budget.previousTotalThousandYen,
    asOfDate: detail.budget.asOfDate,
    expenditures: detail.lines.expenditure,
    revenues: detail.lines.revenue,
    sourceCount: detail.sources.length,
  };
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const budgetId = budgetIdOf(c);
  const data =
    budgetId === null ? null : await loadAdminBudgetEdit(db, budgetId);
  if (!data) {
    return c.notFound();
  }
  const shell = await loadAdminShell(db, admin, c.req.query());
  return { shell, data, now: new Date().toISOString() };
});

const publishFormSchema = z.object({
  checklist: checklistFieldSchema(BUDGET_PUBLISH_CHECKLIST),
});

export const actions = {
  // すべての欄を保存する。公開している予算は、確かめる項目のチェックを求め、
  // 公開できない内容（総額・時点・歳出・出典が空）にはしない。保存すると公開ページも変わる。
  save: defineHandler.withValidator({ body: budgetEditFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const detail = await findCurrent(c);
      if (!detail) {
        return c.notFound();
      }
      const published = detail.budget.publishStatus === "published";
      if (published) {
        const errors: Record<string, string> = findBudgetPublishBlockerFields(
          toBudgetForCheck(body.content)
        );
        if (!hasCheckedAll(body.checklist, BUDGET_PUBLISH_CHECKLIST)) {
          errors.checklist = CHECKLIST_INCOMPLETE_MESSAGE;
        }
        if (Object.keys(errors).length > 0) {
          throw new ValidationError(errors);
        }
      }
      const result = await saveBudgetContent(db, detail.budget.id, body);
      if (!result) {
        return c.notFound();
      }
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      if (published) {
        await recordAuditLog(
          db,
          budgetAuditEntry(admin, result.budget, "budget_updated")
        );
        await purgeBudgetPages(result.budget.fiscalYear, [
          detail.budget.sessionId,
          result.budget.sessionId,
        ]);
      }
      return redirectWithNotice(c, `/admin/budgets/${detail.budget.id}`, {
        kind: published ? "budget_updated" : "budget_saved",
      });
    }
  ),

  // 公開する。確かめる項目（1・2・3・4・5・7・8）のすべてにチェックしていること。
  // 総額・時点・歳出・出典がなければ公開しない。
  publish: defineHandler.withValidator({ body: publishFormSchema })(
    async (c) => {
      const admin = requireAdmin(c);
      const detail = await findCurrent(c);
      if (!detail) {
        return c.notFound();
      }
      const path = `/admin/budgets/${detail.budget.id}`;
      if (detail.budget.publishStatus === "published") {
        return redirectWithNotice(c, path, { kind: "already_done" });
      }
      if (findBudgetPublishBlockers(toForCheck(detail)).length > 0) {
        return redirectWithNotice(c, path, { kind: "budget_publish_blocked" });
      }
      const changed = await publishBudget(db, detail.budget.id);
      if (!changed) {
        return redirectWithNotice(c, path, { kind: "budget_publish_blocked" });
      }
      await recordAuditLog(
        db,
        budgetAuditEntry(admin, detail.budget, "budget_published")
      );
      await purgeBudgetPages(detail.budget.fiscalYear, [
        detail.budget.sessionId,
      ]);
      return redirectWithNotice(c, path, { kind: "budget_published" });
    }
  ),

  // 非公開（下書き）に戻す。公開ページ・トップ・会期のページの欄から外れる。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const detail = await findCurrent(c);
    if (!detail) {
      return c.notFound();
    }
    const path = `/admin/budgets/${detail.budget.id}`;
    const changed = await unpublishBudget(db, detail.budget.id);
    if (!changed) {
      return redirectWithNotice(c, path, { kind: "already_done" });
    }
    await recordAuditLog(
      db,
      budgetAuditEntry(admin, detail.budget, "budget_unpublished")
    );
    await purgeBudgetPages(detail.budget.fiscalYear, [detail.budget.sessionId]);
    return redirectWithNotice(c, path, { kind: "budget_unpublished" });
  }),
};

export const head = defineHead(() => {
  return {
    title: "当初予算の編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
