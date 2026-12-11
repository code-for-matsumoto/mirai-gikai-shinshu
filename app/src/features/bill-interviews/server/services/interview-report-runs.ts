import {
  activeRunCutoff,
  reconcileImportRun,
  type WorkflowInstanceState,
} from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import { INTERVIEW_REPORT_MODEL } from "../../shared/types/interview-report-values.ts";
import { decideInterviewReportStart } from "../../shared/utils/interview-report-material.ts";
import { summarizeIncludedInterviewResponses } from "../repositories/interview-response-repository.ts";
import {
  failStalledInterviewReportRuns,
  findUnfinishedInterviewReportRuns,
  saveInterviewReportRunFailed,
  startInterviewReportRun,
} from "../repositories/interview-report-run-repository.ts";

/**
 * レポートを作る Workflow を起動する関数。Workflow は workflows/ にあり、src/ からは
 * import しないので、呼び出し側（pages/）が渡す。引数には実行の ID だけを入れる（回答の本文を
 * 入れない）。
 */
export type CreateInterviewReportInstance = (input: {
  id: string;
  runId: number;
}) => Promise<void>;

export type StartInterviewReportResult =
  | { ok: true; workflowInstanceId: string; responseCount: number }
  | {
      ok: false;
      reason:
        | "no_responses"
        | "too_many_responses"
        | "too_long"
        | "running"
        | "start_failed";
    };

/**
 * 管理者の操作で、レポートを作り始める（自動では作らない）。
 * - 材料は、いま「含める」とした回答だけ。0件・上限を超えるときは作らない
 * - 長く終わらない「実行中」の記録は、止まったとみなして失敗にする
 * - そのインタビューに実行中のものがあれば、起動しない
 * - 実行の記録（材料の回答の番号と数・文字数）を DB に置いてから、Workflow を起動する
 */
export async function startInterviewReport(
  db: Database,
  input: { interviewId: number; actor: { id: string; name: string } },
  deps: {
    create: CreateInterviewReportInstance;
    now?: Date;
    newId?: () => string;
  }
): Promise<StartInterviewReportResult> {
  const now = deps.now ?? new Date();
  const material = await summarizeIncludedInterviewResponses(
    db,
    input.interviewId
  );
  const decision = decideInterviewReportStart({
    responseCount: material.responseIds.length,
    materialLength: material.materialLength,
  });
  if (!decision.ok) {
    return { ok: false, reason: decision.reason };
  }
  await failStalledInterviewReportRuns(db, {
    interviewId: input.interviewId,
    startedBefore: activeRunCutoff(now),
  });
  const id = deps.newId?.() ?? crypto.randomUUID();
  const runId = await startInterviewReportRun(db, {
    interviewId: input.interviewId,
    workflowInstanceId: id,
    modelId: INTERVIEW_REPORT_MODEL,
    actor: input.actor,
    responseIds: material.responseIds,
    materialLength: material.materialLength,
  });
  if (runId === null) {
    return { ok: false, reason: "running" };
  }
  try {
    await deps.create({ id, runId });
  } catch (error) {
    await saveInterviewReportRunFailed(db, id, {
      errorMessage: `レポートを作る処理を起動できなかった（${error instanceof Error ? error.name : typeof error}）`,
    });
    return { ok: false, reason: "start_failed" };
  }
  return {
    ok: true,
    workflowInstanceId: id,
    responseCount: material.responseIds.length,
  };
}

/**
 * 「実行中」のままの記録について、Workflow の状態を確かめ直し、終わっていれば失敗にする
 * （Workflow は終わるときに自分で記録を直すので、残っているのは途中で止まったもの）。
 */
export async function reconcileInterviewReportRuns(
  db: Database,
  getState: (
    workflowInstanceId: string
  ) => Promise<WorkflowInstanceState | null>,
  now: Date = new Date()
): Promise<void> {
  const unfinished = await findUnfinishedInterviewReportRuns(db);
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
    await saveInterviewReportRunFailed(db, run.workflowInstanceId, {
      errorMessage:
        decision.status === "succeeded"
          ? "処理は終わったが、結果が記録されていなかった"
          : state === null
            ? "処理の状態を確かめられなかった（記録が残っていない）"
            : "処理が途中で止まった",
    });
  }
}
