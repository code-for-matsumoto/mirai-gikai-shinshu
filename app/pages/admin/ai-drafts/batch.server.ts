import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import {
  findAiDraftBatchCandidates,
  findRecentAiDraftBatches,
  findRunningAiDraftBatchForSession,
} from "#src/features/ai-drafts/server/repositories/ai-draft-batch-repository.ts";
import { findRecentAiDraftCosts } from "#src/features/ai-drafts/server/repositories/ai-draft-repository.ts";
import {
  reconcileAiDraftBatches,
  startExplanationDraftBatch,
} from "#src/features/ai-drafts/server/services/ai-draft-batches.ts";
import {
  AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD,
  AI_DRAFT_BATCH_FALLBACK_COST_PER_BILL_MICRO_USD,
  AI_DRAFT_COST_SAMPLE_RUNS,
} from "#src/features/ai-drafts/shared/types/ai-draft-batch-values.ts";
import { AI_DRAFT_MODEL } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import {
  aiDraftBatchSessionQuerySchema,
  aiDraftBatchStartFormSchema,
} from "#src/features/ai-drafts/shared/utils/ai-draft-batch-form.ts";
import {
  defaultBatchBillIds,
  estimateCostPerBill,
} from "#src/features/ai-drafts/shared/utils/ai-draft-batch-plan.ts";
import { toAiDraftBatchView } from "#src/features/ai-drafts/shared/utils/ai-draft-batch-views.ts";
import {
  findAssemblySessionById,
  findAssemblySessions,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import GenerateExplanationDraftsBatch from "../../../workflows/generate-explanation-drafts-batch.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const PATH = "/admin/ai-drafts/batch";

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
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
  const query = aiDraftBatchSessionQuerySchema.parse(c.req.query());
  const [shell, sessions] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAssemblySessions(db),
  ]);
  const availability = checkAiAvailability(env, AI_DRAFT_MODEL);
  const selected =
    query.session === undefined
      ? null
      : (sessions.find((session) => session.id === query.session) ?? null);
  const base = {
    shell,
    sessions: sessions.map((session) => ({
      id: session.id,
      name: formatAssemblySessionName(session),
    })),
    selectedSessionId: selected?.id ?? null,
    now: now.toISOString(),
  };
  if (!selected) {
    return { ...base, form: null, running: null, batches: [] };
  }
  const [candidates, running, recentCosts, batches] = await Promise.all([
    findAiDraftBatchCandidates(db, selected.id),
    findRunningAiDraftBatchForSession(db, selected.id),
    findRecentAiDraftCosts(db, AI_DRAFT_COST_SAMPLE_RUNS),
    findRecentAiDraftBatches(db, { limit: 5, sessionId: selected.id }),
  ]);
  const defaults = defaultBatchBillIds(candidates);
  const defaultIds = new Set(defaults.ids);
  const sessionName = formatAssemblySessionName(selected);
  return {
    ...base,
    running: running && { id: running.id },
    form: {
      session: { id: selected.id, name: sessionName },
      candidates: candidates.map((candidate) => ({
        id: candidate.id,
        numberLabel: formatBillNumber({
          series: candidate.numberSeries,
          number: candidate.number,
        }),
        title: candidate.title,
        marks: [
          candidate.hasExplanation ? "解説あり" : null,
          candidate.hasAiDraft ? "AI の下書きあり" : null,
          candidate.hasRunningDraft ? "下書きを作成中" : null,
        ].filter((mark): mark is string => mark !== null),
        defaultSelected: defaultIds.has(candidate.id),
      })),
      overflow: defaults.overflow,
      costPerBill: estimateCostPerBill(
        recentCosts,
        AI_DRAFT_BATCH_FALLBACK_COST_PER_BILL_MICRO_USD
      ),
      costLimitMicroUsd: AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD,
      // 足りない環境変数の名前（値は出さない）。そろっていれば空。
      missing: availability.available ? [] : availability.missing,
    },
    batches: batches.map((batch) => ({
      ...toAiDraftBatchView(batch, now),
      sessionName,
    })),
  };
});

export const actions = {
  // 会期の議案の解説の下書きを、AI にまとめて作らせる。できた下書きは議案ごとの候補として
  // 残すだけで、解説の書きかけの版にも公開ページにも出ない（キャッシュは消さない）。
  start: defineHandler.withValidator({ body: aiDraftBatchStartFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const keep = { session: String(body.sessionId) };
      const session = await findAssemblySessionById(db, body.sessionId);
      if (!session) {
        return redirectWithNotice(c, PATH, { kind: "not_found" });
      }
      if (!checkAiAvailability(env, AI_DRAFT_MODEL).available) {
        return redirectWithNotice(
          c,
          PATH,
          { kind: "ai_draft_unavailable" },
          keep
        );
      }
      const started = await startExplanationDraftBatch(
        db,
        {
          sessionId: session.id,
          billIds: body.billIds,
          actor: { id: admin.id, name: admin.name },
          sources: body.sources,
        },
        {
          create: async ({ id, batchId }) => {
            await GenerateExplanationDraftsBatch.create({
              id,
              params: { batchId },
            });
          },
        }
      );
      if (!started.ok) {
        return redirectWithNotice(
          c,
          PATH,
          {
            kind:
              started.reason === "running"
                ? "ai_draft_batch_running"
                : started.reason === "invalid_targets"
                  ? "ai_draft_batch_invalid"
                  : "ai_draft_batch_start_failed",
          },
          keep
        );
      }
      // 起動したことだけを残す（資料の本文は残さない）。
      await recordAuditLog(db, {
        actor: admin,
        action: "ai_draft_batch_started",
        target: {
          type: "ai_draft_batch",
          id: started.batchId,
          label: `${formatAssemblySessionName(session)}の議案${body.billIds.length}件（資料${body.sources.length}件）`,
        },
      });
      return redirectWithNotice(
        c,
        `/admin/ai-drafts/batches/${started.batchId}`,
        { kind: "ai_draft_batch_started", count: body.billIds.length }
      );
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "AI の下書きをまとめて作らせる - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
