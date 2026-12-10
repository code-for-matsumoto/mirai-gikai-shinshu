import type { Database } from "#src/lib/database.ts";
import type { SessionTerm } from "../../shared/types/assembly-site-pages.ts";
import type { ImportRunTarget } from "../../shared/types/import-run-values.ts";
import {
  activeRunCutoff,
  reconcileImportRun,
  type WorkflowInstanceState,
} from "../../shared/utils/import-run-state.ts";
import {
  findRunningImportRuns,
  findUnfinishedImportRuns,
  type ImportRun,
  recordImportRunFinished,
  recordImportRunStarted,
} from "../repositories/import-run-repository.ts";

/**
 * 取り込みの Workflow を起動する関数。Workflow は workflows/ にあり、src/ からは
 * import しないので、呼び出し側（pages/・routes/）が渡す。
 */
export type CreateImportInstance = (input: {
  id: string;
  target: ImportRunTarget;
  terms: SessionTerm[] | undefined;
}) => Promise<void>;

export type StartImportResult =
  | { ok: true; workflowInstanceId: string }
  | { ok: false; reason: "running"; running: ImportRun };

/**
 * 管理者の操作で、取り込みを起動する。実行中のものがあれば起動しない
 * （同じページを続けて取りに行かないため。定期実行が動いているときも含む。
 * 会期と議案の取り込みと、名簿の取り込みは、同時に動かさない）。
 * target を省略すると、会期と議案を読む。
 */
export async function startAssemblySiteImport(
  db: Database,
  input: { terms?: SessionTerm[]; target?: ImportRunTarget },
  deps: { create: CreateImportInstance; now?: Date; newId?: () => string }
): Promise<StartImportResult> {
  const now = deps.now ?? new Date();
  const [running] = await findRunningImportRuns(db, activeRunCutoff(now));
  if (running) {
    return { ok: false, reason: "running", running };
  }
  const id = deps.newId?.() ?? crypto.randomUUID();
  const target = input.target ?? "bills";
  const terms = target === "bills" ? input.terms : undefined;
  await deps.create({ id, target, terms });
  // Workflow の側でも、最初のステップで同じ記録を作る（先に作ったほうが残る）。
  await recordImportRunStarted(db, {
    workflowInstanceId: id,
    trigger: "admin",
    target,
    terms: terms ?? null,
  });
  return { ok: true, workflowInstanceId: id };
}

/**
 * 「実行中」のままの記録について、Workflow の状態を確かめ直し、終わっていれば記録を直す。
 * getState は、インスタンスが見つからなければ null を返す。
 */
export async function reconcileImportRuns(
  db: Database,
  getState: (
    workflowInstanceId: string
  ) => Promise<WorkflowInstanceState | null>,
  now: Date = new Date()
): Promise<void> {
  const unfinished = await findUnfinishedImportRuns(db);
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
    if (decision) {
      await recordImportRunFinished(db, run.workflowInstanceId, decision);
    }
  }
}
