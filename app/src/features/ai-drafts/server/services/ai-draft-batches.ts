import {
  activeRunCutoff,
  reconcileImportRun,
  type WorkflowInstanceState,
} from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import {
  AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD,
  type AiDraftBatchStopReason,
} from "../../shared/types/ai-draft-batch-values.ts";
import { AI_DRAFT_MODEL } from "../../shared/types/ai-draft-values.ts";
import {
  decideBatchContinuation,
  judgeMaterialCoverage,
  resolveBatchTargets,
} from "../../shared/utils/ai-draft-batch-plan.ts";
import type { AiDraftSourceInput } from "../../shared/utils/ai-draft-form.ts";
import type { ExplanationDraftGenerator } from "../explanation-draft-generator.ts";
import {
  batchItemRunInstanceId,
  completeAiDraftBatchItem,
  createAiDraftBatch,
  deleteFinishedAiDraftBatchSourceTexts,
  failStalledAiDraftBatches,
  findAiDraftBatch,
  findAiDraftBatchCandidates,
  findAiDraftBatchItem,
  findUnfinishedAiDraftBatches,
  finishAiDraftBatch,
  requestAiDraftBatchStop,
  startAiDraftBatchItemRun,
} from "../repositories/ai-draft-batch-repository.ts";
import {
  type AiDraftRunMetrics,
  failStalledAiDraftRuns,
  findAiDraftRunByInstance,
  findAiExplanationDraftsForRun,
  saveAiDraftFailed,
} from "../repositories/ai-draft-repository.ts";
import { runExplanationDraft } from "./run-explanation-draft.ts";

/*
 * 会期の議案の解説の下書きを、AI にまとめて作らせる（起動・1件ずつの処理・止める・確かめ直す）。
 * 1件の下書きは、1議案ずつのときと同じ runExplanationDraft で作る（議案ごとの実行の記録・
 * 下書きの候補・出力の検査も同じ）。できた下書きは候補として残すだけで、公開しない。
 */

/**
 * まとめての実行の Workflow を起動する関数。Workflow は workflows/ にあり、src/ からは
 * import しないので、呼び出し側（pages/）が渡す。引数には ID だけを入れる。
 */
export type CreateAiDraftBatchInstance = (input: {
  id: string;
  batchId: number;
}) => Promise<void>;

export type StartExplanationDraftBatchResult =
  | { ok: true; batchId: number }
  | {
      ok: false;
      reason: "running" | "start_failed" | "invalid_targets";
    };

/**
 * 管理者の操作で、会期の議案の下書きをまとめて作り始める。
 * - 長く進んでいない「実行中」のまとめての実行は、止まったとみなして失敗にする
 * - 選んだ議案を、会期の議案と突き合わせる（会期にないものがあれば起動しない）
 * - その会期に実行中のまとめての実行があれば、起動しない
 * - 記録・資料の本文・対象の議案を DB に置いてから、Workflow を起動する
 */
export async function startExplanationDraftBatch(
  db: Database,
  input: {
    sessionId: number;
    billIds: number[];
    actor: { id: string; name: string };
    sources: AiDraftSourceInput[];
  },
  deps: {
    create: CreateAiDraftBatchInstance;
    now?: Date;
    newId?: () => string;
    costLimitMicroUsd?: number;
  }
): Promise<StartExplanationDraftBatchResult> {
  const now = deps.now ?? new Date();
  await failStalledAiDraftBatches(db, {
    sessionId: input.sessionId,
    progressBefore: activeRunCutoff(now),
  });
  const candidates = await findAiDraftBatchCandidates(db, input.sessionId);
  const targets = resolveBatchTargets(candidates, input.billIds);
  if (!targets.ok) {
    return { ok: false, reason: "invalid_targets" };
  }
  const id = deps.newId?.() ?? crypto.randomUUID();
  const batch = await createAiDraftBatch(db, {
    sessionId: input.sessionId,
    workflowInstanceId: id,
    modelId: AI_DRAFT_MODEL,
    actor: input.actor,
    sources: input.sources,
    billIds: targets.billIds,
    costLimitMicroUsd:
      deps.costLimitMicroUsd ?? AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD,
  });
  if (!batch) {
    return { ok: false, reason: "running" };
  }
  try {
    await deps.create({ id, batchId: batch.id });
  } catch (error) {
    // 起動できなければ、記録を失敗にして本文を消す（種類だけを残す）。
    await finishAiDraftBatch(db, batch.id, {
      status: "failed",
      errorMessage: `まとめて作る処理を起動できなかった（${error instanceof Error ? error.name : typeof error}）`,
    });
    return { ok: false, reason: "start_failed" };
  }
  return { ok: true, batchId: batch.id };
}

/** 管理者が「止める」を押した。次の議案から止まる。記録したら true。 */
export async function stopExplanationDraftBatch(
  db: Database,
  input: { batchId: number; actorName: string }
): Promise<boolean> {
  return requestAiDraftBatchStop(db, input);
}

/** Workflow のステップの結果として返す、小さな値（本文は入れない）。 */
export type AiDraftBatchItemOutcome = {
  status:
    | "succeeded"
    | "failed"
    | "skipped"
    | "missing"
    | "stopped"
    | "not_running";
  /** true なら、残りの議案を作らない。 */
  stop: boolean;
};

/**
 * 議案1件の下書きを作る。Workflow の1つのステップから呼ぶ（やり直さない）。
 *
 * 1. まとめての実行が実行中でなければ、何もしないで止まる
 * 2. 管理者が「止める」を押した、または費用の目安が上限に達していれば、まとめての実行を
 *    「止めた」にして止まる
 * 3. 議案ごとの実行を足す（その議案をほかで作っている最中なら、飛ばす）
 * 4. 1議案ずつのときと同じ runExplanationDraft で下書きを作って保存する
 * 5. できた下書きが資料に結びつくかを判断し、件数・使った量の合計を足す
 * 前の試みが途中で止まった議案（作成中のまま）は、もう一度は呼ばずに失敗にする（費用を二重にしない）。
 */
export async function runAiDraftBatchItem(
  db: Database,
  input: { batchId: number; billId: number },
  generator: ExplanationDraftGenerator,
  clock: () => number = Date.now
): Promise<AiDraftBatchItemOutcome> {
  const batch = await findAiDraftBatch(db, input.batchId);
  if (!batch || batch.status !== "running") {
    return { status: "not_running", stop: true };
  }
  const item = await findAiDraftBatchItem(db, input);
  if (!item) {
    // 議案が消えた（対象の議案の行も一緒に消える）。
    return { status: "missing", stop: false };
  }
  const runInstanceId = batchItemRunInstanceId(batch, input.billId);
  if (item.status === "running") {
    await saveAiDraftFailed(db, runInstanceId, {
      errorMessage: "処理が途中で止まった",
    });
    await completeAiDraftBatchItem(db, { ...input, status: "failed" });
    return { status: "failed", stop: false };
  }
  if (item.status !== "pending") {
    return { status: item.status, stop: false };
  }
  const stopReason = decideBatchContinuation({
    stopRequested: batch.stopRequestedAt !== null,
    spentMicroUsd: batch.estimatedCostMicroUsd,
    limitMicroUsd: batch.costLimitMicroUsd,
  });
  if (stopReason) {
    await stopBatch(db, batch.id, stopReason);
    return { status: "stopped", stop: true };
  }
  await failStalledAiDraftRuns(db, {
    billId: input.billId,
    startedBefore: activeRunCutoff(new Date(clock())),
  });
  const started = await startAiDraftBatchItemRun(db, {
    batch,
    billId: input.billId,
  });
  if (!started) {
    return { status: "skipped", stop: false };
  }
  await runExplanationDraft(db, runInstanceId, generator, clock);
  const run = await findAiDraftRunByInstance(db, runInstanceId);
  const metrics: AiDraftRunMetrics | null = run && {
    usage:
      run.inputTokens === null && run.outputTokens === null
        ? null
        : {
            inputTokens: run.inputTokens ?? 0,
            outputTokens: run.outputTokens ?? 0,
            cacheReadTokens: run.cacheReadTokens ?? 0,
            cacheWriteTokens: run.cacheWriteTokens ?? 0,
            reasoningTokens: run.reasoningTokens ?? 0,
          },
    durationMs: run.durationMs,
    estimatedCostMicroUsd: run.estimatedCostMicroUsd,
  };
  if (run?.status === "succeeded") {
    const drafts = await findAiExplanationDraftsForRun(db, run.id);
    await completeAiDraftBatchItem(db, {
      ...input,
      status: "succeeded",
      coverage: judgeMaterialCoverage(drafts),
      metrics,
    });
    return { status: "succeeded", stop: false };
  }
  await completeAiDraftBatchItem(db, { ...input, status: "failed", metrics });
  return { status: "failed", stop: false };
}

/**
 * 議案1件のステップが例外で失敗したときに、その議案を失敗にする（次の議案へ進むため）。
 * 失敗の文は、こちらで決めた文とエラーの種類だけ。
 */
export async function failAiDraftBatchItem(
  db: Database,
  input: { batchId: number; billId: number; errorKind: string }
): Promise<AiDraftBatchItemOutcome> {
  const batch = await findAiDraftBatch(db, input.batchId);
  if (!batch) {
    return { status: "not_running", stop: true };
  }
  await saveAiDraftFailed(db, batchItemRunInstanceId(batch, input.billId), {
    errorMessage: `下書きを作る処理が失敗した（${input.errorKind}）`,
  });
  await completeAiDraftBatchItem(db, {
    batchId: input.batchId,
    billId: input.billId,
    status: "failed",
  });
  return { status: "failed", stop: batch.status !== "running" };
}

async function stopBatch(
  db: Database,
  batchId: number,
  reason: AiDraftBatchStopReason
): Promise<void> {
  await finishAiDraftBatch(db, batchId, { status: "stopped", reason });
}

/**
 * 「実行中」のままのまとめての実行について、Workflow の状態を確かめ直し、終わっていれば失敗に
 * する（Workflow は終わるときに自分で記録するので、ここに来るのは、記録の前に止まったときだけ）。
 * 全体では30分を超えるので、記録が残っていないときの判断は、最後に進んだ時刻で見る。
 * 失敗の文は決まった文にする。最後に、終わった実行の資料の本文が残っていれば消す。
 */
export async function reconcileAiDraftBatches(
  db: Database,
  getState: (
    workflowInstanceId: string
  ) => Promise<WorkflowInstanceState | null>,
  now: Date = new Date()
): Promise<void> {
  const unfinished = await findUnfinishedAiDraftBatches(db);
  for (const batch of unfinished) {
    let state: WorkflowInstanceState | null;
    try {
      state = await getState(batch.workflowInstanceId);
    } catch {
      state = null;
    }
    const decision = reconcileImportRun({
      startedAt: batch.lastProgressAt,
      state,
      now,
    });
    if (!decision) {
      continue;
    }
    await finishAiDraftBatch(db, batch.id, {
      status: "failed",
      errorMessage:
        decision.status === "succeeded"
          ? "処理は終わったが、結果が記録されていなかった"
          : state === null
            ? "処理の状態を確かめられなかった（記録が残っていない）"
            : "処理が途中で止まった",
    });
  }
  await deleteFinishedAiDraftBatchSourceTexts(db);
}
