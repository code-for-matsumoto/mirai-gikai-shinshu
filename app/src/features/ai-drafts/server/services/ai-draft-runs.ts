import {
  activeRunCutoff,
  reconcileImportRun,
  type WorkflowInstanceState,
} from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import { AI_DRAFT_MODEL } from "../../shared/types/ai-draft-values.ts";
import type { AiDraftSourceInput } from "../../shared/utils/ai-draft-form.ts";
import {
  deleteFinishedAiDraftSourceTexts,
  failStalledAiDraftRuns,
  findUnfinishedAiDraftRuns,
  saveAiDraftFailed,
  startAiDraftRun,
} from "../repositories/ai-draft-repository.ts";

/**
 * 下書きを作る Workflow を起動する関数。Workflow は workflows/ にあり、src/ からは
 * import しないので、呼び出し側（pages/）が渡す。引数には本文を入れない
 * （Workflow の引数は Cloudflare に残るため。本文は DB から読む）。
 */
export type CreateAiDraftInstance = (input: {
  id: string;
  billId: number;
}) => Promise<void>;

export type StartExplanationDraftResult =
  | { ok: true; workflowInstanceId: string }
  | { ok: false; reason: "running" | "start_failed" };

/**
 * 管理者の操作で、議案の解説の下書きを作り始める。
 * - 長く終わらない「実行中」の記録は、止まったとみなして失敗にする
 * - その議案に実行中のものがあれば、起動しない（同じ解説の実行を重ねない）
 * - 実行の記録と出典の本文を DB に置いてから、Workflow を起動する
 */
export async function startExplanationDraft(
  db: Database,
  input: {
    billId: number;
    actor: { id: string; name: string };
    sources: AiDraftSourceInput[];
  },
  deps: { create: CreateAiDraftInstance; now?: Date; newId?: () => string }
): Promise<StartExplanationDraftResult> {
  const now = deps.now ?? new Date();
  await failStalledAiDraftRuns(db, {
    billId: input.billId,
    startedBefore: activeRunCutoff(now),
  });
  const id = deps.newId?.() ?? crypto.randomUUID();
  const started = await startAiDraftRun(db, {
    billId: input.billId,
    workflowInstanceId: id,
    modelId: AI_DRAFT_MODEL,
    actor: input.actor,
    sources: input.sources,
  });
  if (!started) {
    return { ok: false, reason: "running" };
  }
  try {
    await deps.create({ id, billId: input.billId });
  } catch (error) {
    // 起動できなければ、記録を失敗にして本文を消す（種類だけを残す）。
    await saveAiDraftFailed(db, id, {
      errorMessage: `下書きを作る処理を起動できなかった（${error instanceof Error ? error.name : typeof error}）`,
    });
    return { ok: false, reason: "start_failed" };
  }
  return { ok: true, workflowInstanceId: id };
}

/**
 * 「実行中」のままの記録について、Workflow の状態を確かめ直し、終わっていれば失敗にする
 * （Workflow は終わるときに自分で記録するので、ここに来るのは、記録の前に止まったときだけ）。
 * 失敗の文は決まった文にする（Workflow のエラーの文言に、本文が入っているかもしれないため）。
 * 最後に、終わった実行の出典の本文が残っていれば消す。
 */
export async function reconcileAiDraftRuns(
  db: Database,
  getState: (
    workflowInstanceId: string
  ) => Promise<WorkflowInstanceState | null>,
  now: Date = new Date()
): Promise<void> {
  const unfinished = await findUnfinishedAiDraftRuns(db);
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
    await saveAiDraftFailed(db, run.workflowInstanceId, {
      errorMessage:
        decision.status === "succeeded"
          ? "処理は終わったが、結果が記録されていなかった"
          : state === null
            ? "処理の状態を確かめられなかった（記録が残っていない）"
            : "処理が途中で止まった",
    });
  }
  await deleteFinishedAiDraftSourceTexts(db);
}
