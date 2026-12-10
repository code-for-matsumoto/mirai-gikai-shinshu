import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  BillKind,
  BillNumberSeries,
  BillPublishStatus,
  BillResult,
} from "../types/bill-values.ts";
import { BILL_KIND_LABELS, BILL_RESULT_LABELS } from "./bill-labels.ts";
import { formatBillNumber } from "./bill-number.ts";

export type BillListItem = {
  id: number;
  sessionId: number;
  sessionName: string;
  number: string;
  title: string;
  kindLabel: string;
  /** 議決の結果と日（「原案可決（令和8年12月11日）」）。まだなら「審議中」。 */
  resultLabel: string;
  decided: boolean;
  publishStatus: BillPublishStatus;
  hasPendingCandidate: boolean;
  /** 注目の議案に指定しているか。 */
  featured: boolean;
};

/** 議案の一覧の1行を、画面に出す形にする。 */
export function toBillListItem(
  bill: {
    id: number;
    sessionId: number;
    numberSeries: BillNumberSeries;
    number: number;
    title: string;
    kind: BillKind;
    decidedOn: string | null;
    result: BillResult | null;
    publishStatus: BillPublishStatus;
    featuredAt?: string | null;
  },
  context: {
    sessions: Map<
      number,
      { kind: AssemblySessionKind; year: number; month: number }
    >;
    pendingBillIds: Set<number>;
  }
): BillListItem {
  const session = context.sessions.get(bill.sessionId);
  return {
    id: bill.id,
    sessionId: bill.sessionId,
    sessionName: session ? formatAssemblySessionName(session) : "",
    number: formatBillNumber({
      series: bill.numberSeries,
      number: bill.number,
    }),
    title: bill.title,
    kindLabel: BILL_KIND_LABELS[bill.kind],
    resultLabel:
      bill.result && bill.decidedOn
        ? `${BILL_RESULT_LABELS[bill.result]}（${formatJapaneseDate(bill.decidedOn)}）`
        : "審議中",
    decided: bill.result !== null,
    publishStatus: bill.publishStatus,
    hasPendingCandidate: context.pendingBillIds.has(bill.id),
    featured: Boolean(bill.featuredAt),
  };
}
