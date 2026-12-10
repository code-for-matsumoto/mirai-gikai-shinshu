/**
 * 取り込みの実行（Workflow の1回分）の状態の判断。DB と Workflow には触らない。
 */

/**
 * 「実行中」とみなす時間。1回の実行は、ページの間を2秒あけて24ページまでなので、
 * ふつうは数分で終わる。これより前に始まって終わっていない記録は、止まったものとみなし、
 * 次の起動を止めない。
 */
export const IMPORT_RUN_ACTIVE_MINUTES = 30;

/** Date を、DB の時刻と同じ `YYYY-MM-DDTHH:MM:SSZ` の形にする。 */
export function toDbTimestamp(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

/** この時刻より後に始まった実行だけを「実行中」として数える。 */
export function activeRunCutoff(now: Date): string {
  return toDbTimestamp(
    new Date(now.getTime() - IMPORT_RUN_ACTIVE_MINUTES * 60_000)
  );
}

/**
 * 「実行中」の記録のまま、IMPORT_RUN_ACTIVE_MINUTES より長くたっているか。
 * 管理画面を開くと Workflow に状態を確かめ直す（reconcileImportRun）が、
 * Workflow がまだ動いている（再試行で待っているなど）と答えるあいだは「実行中」のまま残る。
 * 止まっている可能性があるので、画面で分かるようにする。
 */
export function isStalledImportRun(
  run: { status: string; startedAt: string },
  now: Date
): boolean {
  return run.status === "running" && run.startedAt < activeRunCutoff(now);
}

/** Workflow のインスタンスの状態（Cloudflare の InstanceStatus のうち、使うところ）。 */
export type WorkflowInstanceState = {
  status: string;
  error?: { message?: string } | null;
  output?: unknown;
};

export type RunReconciliation =
  | { status: "succeeded"; result: Record<string, unknown> }
  | { status: "failed"; errorMessage: string }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 記録が「実行中」のままの実行について、Workflow の状態から、記録をどう直すかを決める。
 * Workflow は終わるときに自分で記録を直すが、途中で止められたり、記録の前に
 * 失敗したりすると「実行中」のまま残るので、管理画面を開いたときに確かめ直す。
 * state が null は、インスタンスが見つからなかったとき（保存の期限が過ぎたなど）。
 * 直さなくてよければ null を返す。
 */
export function reconcileImportRun(input: {
  startedAt: string;
  state: WorkflowInstanceState | null;
  now: Date;
}): RunReconciliation {
  const { state } = input;
  if (state === null) {
    return input.startedAt < activeRunCutoff(input.now)
      ? {
          status: "failed",
          errorMessage: "実行の状態を確かめられなかった（記録が残っていない）",
        }
      : null;
  }
  switch (state.status) {
    case "complete":
      return {
        status: "succeeded",
        result: isRecord(state.output) ? state.output : {},
      };
    case "errored":
      return {
        status: "failed",
        errorMessage: state.error?.message || "途中で失敗した",
      };
    case "terminated":
      return { status: "failed", errorMessage: "途中で止められた" };
    default:
      return null;
  }
}
