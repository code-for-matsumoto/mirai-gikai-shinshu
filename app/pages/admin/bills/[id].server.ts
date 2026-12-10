import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { findPendingCandidatesForAdmin } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { decideChangeCandidates } from "#src/features/assembly-site/server/services/decide-change-candidates.ts";
import { toCandidateView } from "#src/features/assembly-site/shared/utils/candidate-groups.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findBillDetailForAdmin,
  findBillPathSources,
  replaceBillDeliberationSteps,
  updateBillForAdmin,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import {
  billEditFormSchema,
  deliberationStepsFormSchema,
  toBillEditValues,
} from "#src/features/bills/shared/utils/bill-edit-form.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import {
  getPublicBillPath,
  getPublicPathsForBills,
} from "#src/features/bills/shared/utils/public-bill-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function billIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/bills/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

/** 公開ページのキャッシュを消す。下書きの議案は公開ページに出ていないので消さない。 */
async function purgeBillPages(billId: number): Promise<void> {
  const sources = await findBillPathSources(db, [billId]);
  await purgeCache({ paths: getPublicPathsForBills(sources) });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const billId = billIdOf(c);
  const detail =
    billId === null ? null : await findBillDetailForAdmin(db, billId);
  if (!detail) {
    return c.notFound();
  }
  const [shell, candidates] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findPendingCandidatesForAdmin(db, { billId: detail.bill.id }),
  ]);
  const { bill, session, steps } = detail;
  return {
    shell,
    bill: {
      ...bill,
      numberLabel: formatBillNumber({
        series: bill.numberSeries,
        number: bill.number,
      }),
    },
    session: { id: session.id, name: formatAssemblySessionName(session) },
    // 公開しているときだけ、公開ページへのリンクを出す。
    publicPath:
      bill.publishStatus === "published"
        ? getPublicBillPath({ bill, session })
        : null,
    steps: steps.map((step) => ({
      step: step.step,
      occurredOn: step.occurredOn,
      committeeName: step.committeeName,
      result: step.result,
    })),
    candidate: candidates[0] ? toCandidateView(candidates[0]) : null,
    now: new Date().toISOString(),
  };
});

const candidateSchema = z.object({
  candidateId: z.coerce.number().int().positive(),
});

export const actions = {
  // 議案の項目を保存する。
  save: defineHandler.withValidator({ body: billEditFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const billId = billIdOf(c);
      const detail =
        billId === null ? null : await findBillDetailForAdmin(db, billId);
      if (!detail) {
        return c.notFound();
      }
      await updateBillForAdmin(
        db,
        detail.bill.id,
        toBillEditValues(detail.bill, body)
      );
      if (detail.bill.publishStatus === "published") {
        await purgeBillPages(detail.bill.id);
      }
      return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
        kind: "bill_saved",
      });
    }
  ),

  // 審議の経過を、送った行で置き換える。
  saveSteps: defineHandler.withValidator({ body: deliberationStepsFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const billId = billIdOf(c);
      const detail =
        billId === null ? null : await findBillDetailForAdmin(db, billId);
      if (!detail) {
        return c.notFound();
      }
      await replaceBillDeliberationSteps(db, detail.bill.id, body.steps);
      if (detail.bill.publishStatus === "published") {
        await purgeBillPages(detail.bill.id);
      }
      return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
        kind: "steps_saved",
      });
    }
  ),

  // 公開する。
  publish: defineHandler(async (c) => {
    requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    await updateBillPublishStatus(db, detail.bill.id, "published");
    await purgeBillPages(detail.bill.id);
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "published",
      count: detail.bill.publishStatus === "draft" ? 1 : 0,
    });
  }),

  // 非公開（下書き）に戻す。公開ページから外れる。
  unpublish: defineHandler(async (c) => {
    requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    await updateBillPublishStatus(db, detail.bill.id, "draft");
    await purgeBillPages(detail.bill.id);
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "unpublished",
    });
  }),

  // この議案の変更の候補を反映する。
  applyCandidate: defineHandler.withValidator({ body: candidateSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const outcome = await decideChangeCandidates(db, {
        action: "apply",
        scope: "ids",
        ids: [body.candidateId],
      });
      for (const changedBillId of outcome.changedBillIds) {
        await purgeBillPages(changedBillId);
      }
      return redirectWithNotice(
        c,
        `/admin/bills/${billIdOf(c) ?? ""}`,
        outcome.notice
      );
    }
  ),

  // この議案の変更の候補を「反映しない」にする。
  dismissCandidate: defineHandler.withValidator({ body: candidateSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const outcome = await decideChangeCandidates(db, {
        action: "dismiss",
        scope: "ids",
        ids: [body.candidateId],
      });
      return redirectWithNotice(
        c,
        `/admin/bills/${billIdOf(c) ?? ""}`,
        outcome.notice
      );
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "議案の編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
