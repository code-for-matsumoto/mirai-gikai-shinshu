import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { BillStatus } from "../types/bill-status-values.ts";
import type { BillResult } from "../types/bill-values.ts";
import { BILL_RESULT_LABELS } from "./bill-labels.ts";

/**
 * 議案の詳細の冒頭に出す、いまの状況のひとこと。
 * 県議会が公表している日付と結果だけから書く（推測で予定を書かない）。
 */
export function describeBillStatus(
  bill: { decidedOn: string | null; result: BillResult | null },
  status: BillStatus,
  session: { closedOn: string | null }
): string {
  if (bill.result !== null && bill.decidedOn !== null) {
    const decided = `${formatJapaneseDate(bill.decidedOn)}の本会議で「${BILL_RESULT_LABELS[bill.result]}」となりました。`;
    if (status === "continued") {
      return `${decided}会期が終わったあとも、委員会で審査を続けます。`;
    }
    return decided;
  }
  switch (status) {
    case "reported":
      return "議会への報告で、採決はありません。";
    case "unrecorded":
      return "会期は終わりましたが、このサイトにはまだ結果を載せていません。県議会のサイトで確かめてください。";
    default:
      return session.closedOn === null
        ? "審議中です。"
        : `審議中です。この会期の最終日は${formatJapaneseDate(session.closedOn)}です。`;
  }
}
