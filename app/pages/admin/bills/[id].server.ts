import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { findPendingCandidatesForAdmin } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { decideChangeCandidates } from "#src/features/assembly-site/server/services/decide-change-candidates.ts";
import { toCandidateView } from "#src/features/assembly-site/shared/utils/candidate-groups.ts";
import {
  recordAuditLog,
  recordAuditLogs,
} from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { generatePreviewToken } from "#src/features/bill-explanations/server/preview-token.ts";
import {
  deletePreviewToken,
  findExplanationsForAdmin,
  findPreviewToken,
  findPublishEventsForAdmin,
  replacePreviewToken,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import { hasUnpublishedChanges } from "#src/features/bill-explanations/shared/utils/explanation-changes.ts";
import { billPreviewPath } from "#src/features/bill-explanations/shared/utils/preview-path.ts";
import {
  findBillDetailForAdmin,
  findBillPathSources,
  replaceBillDeliberationSteps,
  setBillFeatured,
  updateBillForAdmin,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import {
  billAuditEntry,
  billPublishAuditEntries,
} from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import {
  billEditFormSchema,
  deliberationStepsFormSchema,
  toBillEditValues,
} from "#src/features/bills/shared/utils/bill-edit-form.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { billSinglePublishFormSchema } from "#src/features/bills/shared/utils/bill-publish-form.ts";
import {
  getPublicBillPath,
  getPublicPathsForBills,
} from "#src/features/bills/shared/utils/public-bill-paths.ts";
import {
  addCorrection,
  findCorrectionsByBillId,
} from "#src/features/corrections/server/repositories/correction-repository.ts";
import { correctionFormSchema } from "#src/features/corrections/shared/utils/correction-form.ts";
import { getPublicPathsForInterviews } from "#src/features/bill-interviews/shared/utils/interview-paths.ts";
import { getPublicPathsForCorrection } from "#src/features/corrections/shared/utils/public-correction-paths.ts";
import {
  findThemes,
  findThemesForBill,
  replaceBillThemes,
} from "#src/features/themes/server/repositories/theme-repository.ts";
import { getPublicPathsForBillThemes } from "#src/features/themes/shared/utils/public-theme-paths.ts";
import { billThemesFormSchema } from "#src/features/themes/shared/utils/theme-forms.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function billIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/bills/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

/**
 * 公開ページのキャッシュを消す。下書きの議案は公開ページに出ていないので消さない。
 * AI インタビューのページも消す（議案を非公開にしたら、すぐ 404 にするため）。
 */
async function purgeBillPages(billId: number): Promise<void> {
  const sources = await findBillPathSources(db, [billId]);
  await purgeCache({
    paths: [
      ...new Set([
        ...getPublicPathsForBills(sources),
        ...getPublicPathsForInterviews(sources),
      ]),
    ],
  });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const billId = billIdOf(c);
  const detail =
    billId === null ? null : await findBillDetailForAdmin(db, billId);
  if (!detail) {
    return c.notFound();
  }
  const [
    shell,
    candidates,
    explanations,
    previewToken,
    events,
    corrections,
    themes,
    billThemes,
  ] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findPendingCandidatesForAdmin(db, { billId: detail.bill.id }),
    findExplanationsForAdmin(db, detail.bill.id),
    findPreviewToken(db, detail.bill.id),
    findPublishEventsForAdmin(db, detail.bill.id),
    findCorrectionsByBillId(db, detail.bill.id),
    findThemes(db),
    findThemesForBill(db, detail.bill.id),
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
    explanations: explanations.map((explanation) => ({
      level: explanation.level,
      publishStatus: explanation.publishStatus,
      headline: explanation.headline,
      hasUnpublishedChanges: hasUnpublishedChanges(explanation),
    })),
    // 共有するので、サイトの URL から書いた完全な URL にする。
    previewUrl: previewToken
      ? new URL(billPreviewPath(previewToken), c.req.url).toString()
      : null,
    events,
    corrections,
    themes: themes.map((theme) => ({ id: theme.id, name: theme.name })),
    selectedThemeIds: billThemes.map((theme) => theme.id),
    today: toJapanDate(new Date()),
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
  // 確かめる項目（議案の基本情報だけを公開するときの 1・3・5）のすべてにチェックしていること。
  publish: defineHandler.withValidator({ body: billSinglePublishFormSchema })(
    async (c) => {
      const admin = requireAdmin(c);
      const billId = billIdOf(c);
      const detail =
        billId === null ? null : await findBillDetailForAdmin(db, billId);
      if (!detail) {
        return c.notFound();
      }
      await updateBillPublishStatus(db, detail.bill.id, "published");
      if (detail.bill.publishStatus === "draft") {
        await recordAuditLogs(
          db,
          billPublishAuditEntries(admin, [detail.bill], "bill_published")
        );
      }
      await purgeBillPages(detail.bill.id);
      return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
        kind: "published",
        count: detail.bill.publishStatus === "draft" ? 1 : 0,
      });
    }
  ),

  // 非公開（下書き）に戻す。公開ページから外れる。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    await updateBillPublishStatus(db, detail.bill.id, "draft");
    if (detail.bill.publishStatus === "published") {
      await recordAuditLogs(
        db,
        billPublishAuditEntries(admin, [detail.bill], "bill_unpublished")
      );
    }
    await purgeBillPages(detail.bill.id);
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "unpublished",
    });
  }),

  // プレビューの URL を作る（あれば作り直す。前の URL は使えなくなる）。
  createPreview: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    const existed = (await findPreviewToken(db, detail.bill.id)) !== null;
    await replacePreviewToken(db, detail.bill.id, generatePreviewToken());
    // URL の鍵（トークン）は記録に残さない。
    await recordAuditLog(
      db,
      billAuditEntry(
        admin,
        detail.bill,
        existed ? "preview_recreated" : "preview_created"
      )
    );
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "preview_created",
    });
  }),

  // プレビューの URL を消す（見られなくする）。
  deletePreview: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    if ((await findPreviewToken(db, detail.bill.id)) !== null) {
      await deletePreviewToken(db, detail.bill.id);
      await recordAuditLog(
        db,
        billAuditEntry(admin, detail.bill, "preview_deleted")
      );
    }
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "preview_deleted",
    });
  }),

  // 訂正の記録を足す。議案のページと、訂正の履歴のページに出る。
  addCorrection: defineHandler.withValidator({ body: correctionFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const billId = billIdOf(c);
      const detail =
        billId === null ? null : await findBillDetailForAdmin(db, billId);
      if (!detail) {
        return c.notFound();
      }
      await addCorrection(db, {
        ...body,
        billId: detail.bill.id,
        pagePath: getPublicBillPath(detail),
        pageTitle: detail.bill.title,
      });
      // 訂正の本文は記録に残さない（どの議案かだけ）。
      await recordAuditLog(
        db,
        billAuditEntry(admin, detail.bill, "correction_added")
      );
      await purgeCache({ paths: getPublicPathsForCorrection() });
      if (detail.bill.publishStatus === "published") {
        await purgeBillPages(detail.bill.id);
      }
      return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
        kind: "correction_added",
      });
    }
  ),

  // テーマを、チェックしたものに置き換える。議案の保存と同じく、操作の記録には残さない。
  saveThemes: defineHandler.withValidator({ body: billThemesFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const billId = billIdOf(c);
      const detail =
        billId === null ? null : await findBillDetailForAdmin(db, billId);
      if (!detail) {
        return c.notFound();
      }
      const { added, removed } = await replaceBillThemes(
        db,
        detail.bill.id,
        body.themeIds
      );
      if (
        detail.bill.publishStatus === "published" &&
        added.length + removed.length > 0
      ) {
        // 議案のページ（テーマのリンク）、トップ（テーマの件数）、付いている・外したテーマのページ。
        await purgeBillPages(detail.bill.id);
        await purgeCache({
          paths: getPublicPathsForBillThemes(
            removed.map((theme) => theme.slug)
          ),
        });
      }
      return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
        kind: "bill_themes_saved",
      });
    }
  ),

  // 注目の議案にする（トップの「注目の議案」に出す。公開している議案だけが出る）。
  feature: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    const changed = await setBillFeatured(db, detail.bill.id, true);
    if (changed) {
      await recordAuditLog(
        db,
        billAuditEntry(admin, detail.bill, "bill_featured")
      );
      if (detail.bill.publishStatus === "published") {
        await purgeCache({ paths: ["/"] });
      }
    }
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "featured",
      count: changed ? 1 : 0,
    });
  }),

  // 注目の議案から外す。
  unfeature: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const billId = billIdOf(c);
    const detail =
      billId === null ? null : await findBillDetailForAdmin(db, billId);
    if (!detail) {
      return c.notFound();
    }
    const changed = await setBillFeatured(db, detail.bill.id, false);
    if (changed) {
      await recordAuditLog(
        db,
        billAuditEntry(admin, detail.bill, "bill_unfeatured")
      );
      if (detail.bill.publishStatus === "published") {
        await purgeCache({ paths: ["/"] });
      }
    }
    return redirectWithNotice(c, `/admin/bills/${detail.bill.id}`, {
      kind: "unfeatured",
      count: changed ? 1 : 0,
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
