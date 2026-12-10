import type { BillStatus } from "../types/bill-status-values.ts";
import {
  BILL_DELIBERATION_STEPS,
  type BillDeliberationStep,
  type BillResult,
} from "../types/bill-values.ts";

/**
 * 審議の流れの各段階の状態。
 * - done: 済み
 * - current: 済みで、いちばん新しい段階（まだ結論が出ていない議案の「いまここ」）
 * - upcoming: これから
 * - not_recorded: あとの段階は済んでいるが、この段階の記録がない
 *   （付託を省いて本会議で採決した議案や、県議会のページに日付がないもの）
 * - not_applicable: 採決のない報告の、上程より後の段階
 */
export type DeliberationStageState =
  | "done"
  | "current"
  | "upcoming"
  | "not_recorded"
  | "not_applicable";

export type DeliberationRecord = {
  occurredOn: string;
  committeeName: string | null;
  result: BillResult | null;
};

export type DeliberationStage = {
  step: BillDeliberationStep;
  state: DeliberationStageState;
  /** この段階の記録。予算案は複数の委員会に付託されるので、何件もありうる。 */
  records: DeliberationRecord[];
};

type BillForProgress = {
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
};

type StepRecord = DeliberationRecord & { step: BillDeliberationStep };

/**
 * 審議の経過（起きた順に並んだもの）と議案の要約から、
 * 上程 → 委員会付託 → 委員会採決 → 本会議採決 の4段階の状態を作る。
 * 経過の行がなくても、議案の上程日・議決日・結果があれば、その段階は済みにする
 * （県議会の一覧のページからは、上程日と議決の結果しか分からないことが多いため）。
 */
export function buildDeliberationProgress(
  bill: BillForProgress,
  steps: readonly StepRecord[],
  status: BillStatus
): DeliberationStage[] {
  const recordsByStep = BILL_DELIBERATION_STEPS.map((step) =>
    steps
      .filter((record) => record.step === step)
      .map(({ occurredOn, committeeName, result }) => ({
        occurredOn,
        committeeName,
        result,
      }))
  );

  const introducedIndex = BILL_DELIBERATION_STEPS.indexOf("introduced");
  const decidedIndex = BILL_DELIBERATION_STEPS.indexOf("decided");
  if (recordsByStep[introducedIndex].length === 0 && bill.introducedOn) {
    recordsByStep[introducedIndex].push({
      occurredOn: bill.introducedOn,
      committeeName: null,
      result: null,
    });
  }
  if (
    recordsByStep[decidedIndex].length === 0 &&
    bill.decidedOn &&
    bill.result
  ) {
    recordsByStep[decidedIndex].push({
      occurredOn: bill.decidedOn,
      committeeName: null,
      result: bill.result,
    });
  }

  let lastDoneIndex = -1;
  recordsByStep.forEach((records, index) => {
    if (records.length > 0) {
      lastDoneIndex = index;
    }
  });
  // 結論が出ていない議案は、いちばん新しい段階を「いまここ」にする。
  const markCurrent =
    status === "pending" || status === "continued" || status === "unrecorded";

  return BILL_DELIBERATION_STEPS.map((step, index) => {
    const records = recordsByStep[index];
    let state: DeliberationStageState;
    if (index > lastDoneIndex) {
      state = status === "reported" ? "not_applicable" : "upcoming";
    } else if (records.length === 0) {
      state = "not_recorded";
    } else if (index === lastDoneIndex && markCurrent) {
      state = "current";
    } else {
      state = "done";
    }
    return { step, state, records };
  });
}
