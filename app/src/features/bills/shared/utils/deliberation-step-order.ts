import {
  BILL_DELIBERATION_STEPS,
  type BillDeliberationStep,
} from "../types/bill-values.ts";

/**
 * 審議の経過を、起きた順に並べるための比較関数。
 * 日付の順に並べ、同じ日（上程の日に採決する人事案など）は段階の順にする。
 * 同じ日の同じ段階（予算案を複数の委員会に付託するなど）は、元の順のまま。
 */
export function compareDeliberationSteps(
  a: { occurredOn: string; step: BillDeliberationStep },
  b: { occurredOn: string; step: BillDeliberationStep }
): number {
  if (a.occurredOn !== b.occurredOn) {
    return a.occurredOn < b.occurredOn ? -1 : 1;
  }
  return (
    BILL_DELIBERATION_STEPS.indexOf(a.step) -
    BILL_DELIBERATION_STEPS.indexOf(b.step)
  );
}
