import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  findRecentAiDraftRuns,
  summarizeAiDraftUsage,
} from "#src/features/ai-drafts/server/repositories/ai-draft-repository.ts";
import { reconcileAiDraftRuns } from "#src/features/ai-drafts/server/services/ai-draft-runs.ts";
import { AI_DRAFT_MODEL } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import {
  startOfJapanMonthUtc,
  toAiDraftRunView,
} from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import GenerateExplanationDraft from "../../workflows/generate-explanation-draft.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  await reconcileAiDraftRuns(
    db,
    async (id) => {
      const instance = await GenerateExplanationDraft.get(id);
      return instance.status();
    },
    now
  );
  const month = startOfJapanMonthUtc(now);
  const [shell, runs, usage] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findRecentAiDraftRuns(db, 50),
    summarizeAiDraftUsage(db, month.startedFrom),
  ]);
  const availability = checkAiAvailability(env, AI_DRAFT_MODEL);
  return {
    shell,
    modelId: AI_DRAFT_MODEL,
    missing: availability.available ? [] : availability.missing,
    month: {
      label: month.label,
      runs: usage.runs,
      inputTokens: usage.inputTokens.toLocaleString("ja-JP"),
      outputTokens: usage.outputTokens.toLocaleString("ja-JP"),
      cost: formatMicroUsd(usage.estimatedCostMicroUsd),
    },
    runs: runs.map((run) => ({
      ...toAiDraftRunView(run),
      bill: { id: run.bill.id, label: formatBillAuditLabel(run.bill) },
    })),
    now: now.toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "AI の下書き - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
