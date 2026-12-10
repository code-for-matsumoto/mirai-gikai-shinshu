import {
  activeRunCutoff,
  reconcileImportRun,
  type WorkflowInstanceState,
} from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import {
  AI_QUESTION_SUMMARY_DRAFT_RETENTION_DAYS,
  type MinutesSource,
  QUESTION_SUMMARY_MODEL,
} from "../../shared/types/question-summary-values.ts";
import {
  deleteFinishedQuestionSummarySourceTexts,
  deleteOldAiQuestionSummaryDrafts,
  failStalledQuestionSummaryRuns,
  findUnfinishedQuestionSummaryRuns,
  saveQuestionSummaryRunFailed,
  startQuestionSummaryRun,
} from "../repositories/question-summary-run-repository.ts";

/**
 * 要約の下書きを作る Workflow を起動する関数。Workflow は workflows/ にあり、src/ からは
 * import しないので、呼び出し側（pages/）が渡す。引数には本文を入れない。
 */
export type CreateQuestionSummaryInstance = (input: {
  id: string;
  summaryId: number;
}) => Promise<void>;

export type StartQuestionSummaryResult =
  | { ok: true; workflowInstanceId: string }
  | { ok: false; reason: "running" | "start_failed" };

/**
 * 管理者の操作で、要約の下書きを作り始める。
 * - 長く終わらない「実行中」の記録は、止まったとみなして失敗にする
 * - その要約に実行中のものがあれば、起動しない
 * - 実行の記録と会議録の本文を DB に置いてから、Workflow を起動する
 */
export async function startQuestionSummaryDraft(
  db: Database,
  input: {
    summaryId: number;
    actor: { id: string; name: string };
    source: MinutesSource;
    text: string;
  },
  deps: {
    create: CreateQuestionSummaryInstance;
    now?: Date;
    newId?: () => string;
  }
): Promise<StartQuestionSummaryResult> {
  const now = deps.now ?? new Date();
  await failStalledQuestionSummaryRuns(db, {
    summaryId: input.summaryId,
    startedBefore: activeRunCutoff(now),
  });
  const id = deps.newId?.() ?? crypto.randomUUID();
  const started = await startQuestionSummaryRun(db, {
    summaryId: input.summaryId,
    workflowInstanceId: id,
    modelId: QUESTION_SUMMARY_MODEL,
    actor: input.actor,
    source: input.source,
    text: input.text,
  });
  if (!started) {
    return { ok: false, reason: "running" };
  }
  try {
    await deps.create({ id, summaryId: input.summaryId });
  } catch (error) {
    await saveQuestionSummaryRunFailed(db, id, {
      errorMessage: `下書きを作る処理を起動できなかった（${error instanceof Error ? error.name : typeof error}）`,
    });
    return { ok: false, reason: "start_failed" };
  }
  return { ok: true, workflowInstanceId: id };
}

/** AI の下書き（会議録からの抜き出しを含む）を消す境目の時刻。 */
export function aiDraftRetentionCutoff(now: Date): string {
  const cutoff = new Date(
    now.getTime() -
      AI_QUESTION_SUMMARY_DRAFT_RETENTION_DAYS * 24 * 60 * 60 * 1000
  );
  return cutoff.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * 「実行中」のままの記録について、Workflow の状態を確かめ直し、終わっていれば失敗にする。
 * 最後に、終わった実行の会議録の本文と、日数のたった AI の下書きを消す。
 */
export async function reconcileQuestionSummaryRuns(
  db: Database,
  getState: (
    workflowInstanceId: string
  ) => Promise<WorkflowInstanceState | null>,
  now: Date = new Date()
): Promise<void> {
  const unfinished = await findUnfinishedQuestionSummaryRuns(db);
  for (const run of unfinished) {
    let state: WorkflowInstanceState | null;
    try {
      state = await getState(run.workflowInstanceId);
    } catch {
      state = null;
    }
    const decision = reconcileImportRun({
      startedAt: run.startedAt,
      state,
      now,
    });
    if (!decision) {
      continue;
    }
    await saveQuestionSummaryRunFailed(db, run.workflowInstanceId, {
      errorMessage:
        decision.status === "succeeded"
          ? "処理は終わったが、結果が記録されていなかった"
          : state === null
            ? "処理の状態を確かめられなかった（記録が残っていない）"
            : "処理が途中で止まった",
    });
  }
  await deleteFinishedQuestionSummarySourceTexts(db);
  await deleteOldAiQuestionSummaryDrafts(db, aiDraftRetentionCutoff(now));
}
