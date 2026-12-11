import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  findAiDraftBatch,
  findAiDraftBatchItems,
} from "#src/features/ai-drafts/server/repositories/ai-draft-batch-repository.ts";
import {
  reconcileAiDraftBatches,
  stopExplanationDraftBatch,
} from "#src/features/ai-drafts/server/services/ai-draft-batches.ts";
import {
  AI_DRAFT_MATERIAL_COVERAGE_LABELS,
  batchItemStatusLabel,
  toAiDraftBatchView,
} from "#src/features/ai-drafts/shared/utils/ai-draft-batch-views.ts";
import { formatDuration } from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { findAssemblySessionById } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import GenerateExplanationDraftsBatch from "../../../../workflows/generate-explanation-drafts-batch.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function batchIdOf(c: Context): number | null {
  const { id } = c.req.param() as PageParams<"/admin/ai-drafts/batches/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const batchId = batchIdOf(c);
  if (batchId === null) {
    return c.notFound();
  }
  const now = new Date();
  // 「実行中」のままの記録は、Workflow の状態を確かめて直してから出す。
  await reconcileAiDraftBatches(
    db,
    async (id) => {
      const instance = await GenerateExplanationDraftsBatch.get(id);
      return instance.status();
    },
    now
  );
  const batch = await findAiDraftBatch(db, batchId);
  if (!batch) {
    return c.notFound();
  }
  const [shell, session, items] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAssemblySessionById(db, batch.sessionId),
    findAiDraftBatchItems(db, batch.id),
  ]);
  const itemViews = items.map((item) => ({
    id: item.id,
    billId: item.bill.id,
    numberLabel: formatBillNumber({
      series: item.bill.numberSeries,
      number: item.bill.number,
    }),
    title: item.bill.title,
    status: item.status,
    statusLabel: batchItemStatusLabel(item.status, batch.status),
    coverage: item.materialCoverage,
    coverageLabel: item.materialCoverage
      ? AI_DRAFT_MATERIAL_COVERAGE_LABELS[item.materialCoverage]
      : null,
    // 失敗の理由・飛ばした理由は、こちらで決めた文だけ（本文は記録にない）。
    reason:
      item.status === "failed"
        ? (item.run?.errorMessage ?? null)
        : (item.note ?? null),
    cost:
      item.run && item.run.status !== "running"
        ? formatMicroUsd(item.run.estimatedCostMicroUsd)
        : null,
    duration: item.run ? formatDuration(item.run.durationMs) : null,
  }));
  return {
    shell,
    sessionName: session ? formatAssemblySessionName(session) : "（会期なし）",
    sessionId: batch.sessionId,
    batch: {
      ...toAiDraftBatchView(batch, now),
      sources: batch.sources,
    },
    items: itemViews,
    coverageCounts: {
      found: itemViews.filter((item) => item.coverage === "found").length,
      citedNotFound: itemViews.filter(
        (item) => item.coverage === "cited_not_found"
      ).length,
      none: itemViews.filter((item) => item.coverage === "none").length,
    },
    now: now.toISOString(),
  };
});

export const actions = {
  // 「止める」。いま作っている議案が終わったところで止まり、残りは作らない。
  stop: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const batchId = batchIdOf(c);
    if (batchId === null) {
      return c.notFound();
    }
    const path = `/admin/ai-drafts/batches/${batchId}`;
    const batch = await findAiDraftBatch(db, batchId);
    if (!batch) {
      return redirectWithNotice(c, path, { kind: "not_found" });
    }
    const changed = await stopExplanationDraftBatch(db, {
      batchId,
      actorName: admin.name,
    });
    if (!changed) {
      return redirectWithNotice(c, path, {
        kind: "ai_draft_batch_not_running",
      });
    }
    const session = await findAssemblySessionById(db, batch.sessionId);
    await recordAuditLog(db, {
      actor: admin,
      action: "ai_draft_batch_stopped",
      target: {
        type: "ai_draft_batch",
        id: batch.id,
        label: `${session ? formatAssemblySessionName(session) : "会期"}の議案${batch.targetCount}件`,
      },
    });
    return redirectWithNotice(c, path, {
      kind: "ai_draft_batch_stop_requested",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "AI の下書きのまとめての作成 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
