import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findExplanationForAdmin,
  findPreviewToken,
  publishExplanation,
  saveExplanationDraft,
  unpublishExplanation,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { hasUnpublishedChanges } from "#src/features/bill-explanations/shared/utils/explanation-changes.ts";
import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import {
  explanationEditFormSchema,
  explanationLevelSchema,
  explanationPublishFormSchema,
} from "#src/features/bill-explanations/shared/utils/explanation-forms.ts";
import {
  markdownBlocksToPlain,
  parseExplanationMarkdown,
} from "#src/features/bill-explanations/shared/utils/explanation-markdown.ts";
import { billPreviewPath } from "#src/features/bill-explanations/shared/utils/preview-path.ts";
import {
  findBillDetailForAdmin,
  findBillPathSources,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { billAuditEntry } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import {
  getPublicBillPath,
  getPublicPathsForBills,
} from "#src/features/bills/shared/utils/public-bill-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function paramsOf(c: Context) {
  const { id, level } =
    c.req.param() as PageParams<"/admin/bills/[id]/explanations/[level]">;
  const billId = z.coerce.number().int().positive().safeParse(id);
  const parsedLevel = explanationLevelSchema.safeParse(level);
  return billId.success && parsedLevel.success
    ? { billId: billId.data, level: parsedLevel.data }
    : null;
}

/** URL の議案と詳しさ。議案がなければ null。 */
async function findTarget(c: Context) {
  const params = paramsOf(c);
  if (!params) {
    return null;
  }
  const detail = await findBillDetailForAdmin(db, params.billId);
  return detail ? { ...params, detail } : null;
}

/** 操作の記録に残す、議案のどの部分か（本文は残さない）。 */
function explanationAuditDetail(level: ExplanationLevel): string {
  return `解説（${EXPLANATION_LEVEL_LABELS[level]}）`;
}

function editPath(billId: number, level: string): string {
  return `/admin/bills/${billId}/explanations/${level}`;
}

/** 公開ページのキャッシュを消す。議案が下書きなら、公開ページに出ていないので消さない。 */
async function purgeBillPages(
  billId: number,
  billPublished: boolean
): Promise<void> {
  if (!billPublished) {
    return;
  }
  const sources = await findBillPathSources(db, [billId]);
  await purgeCache({ paths: getPublicPathsForBills(sources) });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const target = await findTarget(c);
  if (!target) {
    return c.notFound();
  }
  const { billId, level, detail } = target;
  const [shell, explanation, previewToken] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findExplanationForAdmin(db, billId, level),
    findPreviewToken(db, billId),
  ]);
  const { bill, session } = detail;
  return {
    shell,
    level,
    bill: {
      id: bill.id,
      title: bill.title,
      numberLabel: formatBillNumber({
        series: bill.numberSeries,
        number: bill.number,
      }),
      publishStatus: bill.publishStatus,
    },
    session: { name: formatAssemblySessionName(session) },
    explanation: explanation && {
      headline: explanation.headline,
      summary: explanation.summary,
      body: explanation.body,
      origin: explanation.origin,
      sources: explanation.sources,
      publishStatus: explanation.publishStatus,
      revision: explanation.revision,
      updatedAt: explanation.updatedAt,
      hasUnpublishedChanges: hasUnpublishedChanges(explanation),
      // 本文の文字数（Markdown の記号を除いた数）。書く量の目安と比べるため。
      bodyLength: markdownBlocksToPlain(
        parseExplanationMarkdown(explanation.body)
      ).replace(/\s/g, "").length,
    },
    previewPath: previewToken ? billPreviewPath(previewToken) : null,
    publicPath:
      bill.publishStatus === "published"
        ? getPublicBillPath({ bill, session })
        : null,
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 書きかけの版を保存する。公開ページは変わらないので、キャッシュは消さない。
  save: defineHandler.withValidator({ body: explanationEditFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const target = await findTarget(c);
      if (!target) {
        return c.notFound();
      }
      await saveExplanationDraft(db, target.billId, target.level, body);
      return redirectWithNotice(c, editPath(target.billId, target.level), {
        kind: "explanation_saved",
      });
    }
  ),

  // 公開の前に確かめる項目のすべてにチェックしたうえで、書きかけの版を公開する。
  publish: defineHandler.withValidator({ body: explanationPublishFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const target = await findTarget(c);
      if (!target) {
        return c.notFound();
      }
      const outcome = await publishExplanation(db, {
        billId: target.billId,
        level: target.level,
        checkedRevision: body.checkedRevision,
        actor: { id: admin.id, name: admin.name },
      });
      const path = editPath(target.billId, target.level);
      switch (outcome.kind) {
        case "not_found":
          return redirectWithNotice(c, path, { kind: "not_found" });
        case "stale":
          return redirectWithNotice(c, path, { kind: "explanation_stale" });
        case "published":
        case "updated":
          await recordAuditLog(
            db,
            billAuditEntry(
              admin,
              target.detail.bill,
              outcome.kind === "published"
                ? "explanation_published"
                : "explanation_updated",
              explanationAuditDetail(target.level)
            )
          );
          await purgeBillPages(
            target.billId,
            target.detail.bill.publishStatus === "published"
          );
          return redirectWithNotice(c, path, {
            kind:
              outcome.kind === "published"
                ? "explanation_published"
                : "explanation_updated",
          });
      }
    }
  ),

  // 非公開（下書き）に戻す。公開ページから外れる。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    const changed = await unpublishExplanation(db, {
      billId: target.billId,
      level: target.level,
      actor: { id: admin.id, name: admin.name },
    });
    if (changed) {
      await recordAuditLog(
        db,
        billAuditEntry(
          admin,
          target.detail.bill,
          "explanation_unpublished",
          explanationAuditDetail(target.level)
        )
      );
      await purgeBillPages(
        target.billId,
        target.detail.bill.publishStatus === "published"
      );
    }
    return redirectWithNotice(c, editPath(target.billId, target.level), {
      kind: changed ? "explanation_unpublished" : "not_found",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "解説の編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
