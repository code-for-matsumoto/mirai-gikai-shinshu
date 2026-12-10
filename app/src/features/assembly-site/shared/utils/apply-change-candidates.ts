import type {
  BillKind,
  BillNumberSeries,
  BillResult,
} from "#src/features/bills/shared/types/bill-values.ts";
import type {
  BillChangeField,
  BillFieldChange,
} from "../types/bill-change-candidate-values.ts";
import { classifyBillKind } from "./classify-bill-kind.ts";

/**
 * 「変更の候補」を議案に反映するときの決まり。DB には触らず、何をするかだけを返す。
 */

/** 反映の判断に使う、議案のいまの値。 */
export type BillCurrentValues = {
  id: number;
  numberSeries: BillNumberSeries;
  title: string;
  kind: BillKind;
  kindSetManually: boolean;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
};

export type CandidateToApply = {
  id: number;
  billId: number;
  changes: BillFieldChange[];
};

/**
 * 候補の状態。
 * - ready: 反映できる
 * - already_applied: 議案がすでに「変更後」の値になっている（手で直した）。反映済みにする
 * - stale: 議案のいまの値が、候補の「変更前」と違う（だれかが先に手で直した）。反映しない
 * - invalid: 反映すると、議案の決まり（議決日と結果は両方あるか両方ないか、など）に反する
 */
export type CandidateState = "ready" | "already_applied" | "stale" | "invalid";

export type BillUpdateFromCandidate = Partial<{
  title: string;
  kind: BillKind;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
}>;

function currentValue(
  bill: BillCurrentValues,
  field: BillChangeField
): string | null {
  return bill[field];
}

/** 候補を反映したあとの議案の値。 */
function appliedValues(
  bill: BillCurrentValues,
  changes: BillFieldChange[]
): Record<BillChangeField, string | null> {
  const values: Record<BillChangeField, string | null> = {
    title: bill.title,
    submittingCommittee: bill.submittingCommittee,
    introducedOn: bill.introducedOn,
    decidedOn: bill.decidedOn,
    result: bill.result,
  };
  for (const change of changes) {
    values[change.field] = change.to;
  }
  return values;
}

/** 反映したあとの値が、議案の決まり（db/schema/bills.ts の CHECK 制約）に合うか。 */
function satisfiesBillRules(
  bill: BillCurrentValues,
  values: Record<BillChangeField, string | null>
): boolean {
  if (values.title === null || values.title.trim() === "") {
    return false;
  }
  if ((values.result === null) !== (values.decidedOn === null)) {
    return false;
  }
  if (
    values.introducedOn !== null &&
    values.decidedOn !== null &&
    values.decidedOn < values.introducedOn
  ) {
    return false;
  }
  if (
    values.submittingCommittee !== null &&
    bill.numberSeries !== "committee"
  ) {
    return false;
  }
  return true;
}

/** 候補を、議案のいまの値と比べて、反映できるかを決める。 */
export function assessCandidate(
  candidate: Pick<CandidateToApply, "changes">,
  bill: BillCurrentValues
): CandidateState {
  const { changes } = candidate;
  if (
    changes.every((change) => currentValue(bill, change.field) === change.to)
  ) {
    return "already_applied";
  }
  if (
    changes.some((change) => currentValue(bill, change.field) !== change.from)
  ) {
    return "stale";
  }
  return satisfiesBillRules(bill, appliedValues(bill, changes))
    ? "ready"
    : "invalid";
}

export type CandidateApplicationPlan = {
  /**
   * 議案を書き換える候補。guards は、書き換える直前にも議案がこの値であること
   * （確かめてから書くまでの間に、ほかの人が直していないこと）を条件にするための値。
   */
  updates: {
    candidateId: number;
    billId: number;
    values: BillUpdateFromCandidate;
    guards: Partial<Record<BillChangeField, string | null>>;
    /** 反映したあとの議案が、この値になっていれば反映済みにする。 */
    expected: Partial<Record<BillChangeField, string | null>>;
  }[];
  /** 議案がすでに変更後の値なので、書き換えずに反映済みにする候補。 */
  alreadyApplied: {
    candidateId: number;
    billId: number;
    expected: Partial<Record<BillChangeField, string | null>>;
  }[];
  /** 変更前の値が、いまの議案と違うので反映しない候補。 */
  stale: number[];
  /** 反映すると議案の決まりに反するので反映しない候補。 */
  invalid: number[];
  /** 議案が見つからない候補（消されたなど）。 */
  missing: number[];
};

/**
 * 候補をまとめて反映する計画を立てる。候補は丸ごと反映する（議決日と結果は、
 * 片方だけを反映すると議案の決まりに反するため、列ごとには選ばせない）。
 * 件名が変わる議案は、種類を手で直していなければ、件名から種類を判断し直す
 * （取り込みで下書きを更新するときと同じ）。
 */
export function planCandidateApplication(
  candidates: CandidateToApply[],
  bills: BillCurrentValues[]
): CandidateApplicationPlan {
  const plan: CandidateApplicationPlan = {
    updates: [],
    alreadyApplied: [],
    stale: [],
    invalid: [],
    missing: [],
  };
  const billsById = new Map(bills.map((bill) => [bill.id, bill]));
  const seenBills = new Set<number>();

  for (const candidate of candidates) {
    const bill = billsById.get(candidate.billId);
    // 1つの議案の候補は1つまで（判断待ちの一意制約）。念のため2つ目は反映しない。
    if (!bill || seenBills.has(bill.id)) {
      plan.missing.push(candidate.id);
      continue;
    }
    seenBills.add(bill.id);

    const expected = Object.fromEntries(
      candidate.changes.map((change) => [change.field, change.to])
    );
    const state = assessCandidate(candidate, bill);
    if (state === "already_applied") {
      plan.alreadyApplied.push({
        candidateId: candidate.id,
        billId: bill.id,
        expected,
      });
      continue;
    }
    if (state === "stale") {
      plan.stale.push(candidate.id);
      continue;
    }
    if (state === "invalid") {
      plan.invalid.push(candidate.id);
      continue;
    }

    const values: BillUpdateFromCandidate = { ...expected };
    const newTitle = values.title;
    if (newTitle !== undefined && !bill.kindSetManually) {
      const kind = classifyBillKind(newTitle);
      if (kind !== bill.kind) {
        values.kind = kind;
      }
    }
    plan.updates.push({
      candidateId: candidate.id,
      billId: bill.id,
      values,
      guards: Object.fromEntries(
        candidate.changes.map((change) => [change.field, change.from])
      ),
      expected,
    });
  }
  return plan;
}
