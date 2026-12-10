import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { BILL_RESULTS } from "#src/features/bills/shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import type { BillChangeField } from "../types/bill-change-candidate-values.ts";

/** 変更の候補の列の表示名。 */
export const BILL_CHANGE_FIELD_LABELS: Record<BillChangeField, string> = {
  title: "件名",
  submittingCommittee: "提出した委員会",
  introducedOn: "上程日",
  decidedOn: "議決日",
  result: "議決の結果",
};

const resultValues: readonly string[] = BILL_RESULTS;

/** 変更前・変更後の値を、画面に出す文にする。日付は和暦、結果は県議会の語にする。 */
export function formatChangeValue(
  field: BillChangeField,
  value: string | null
): string {
  if (value === null) {
    return "（なし）";
  }
  if (field === "introducedOn" || field === "decidedOn") {
    return formatJapaneseDate(value);
  }
  if (field === "result" && resultValues.includes(value)) {
    return BILL_RESULT_LABELS[value as keyof typeof BILL_RESULT_LABELS];
  }
  return value;
}
