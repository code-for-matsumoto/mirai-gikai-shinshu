import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import type {
  BillNumberSeries,
  BillPublishStatus,
} from "#src/features/bills/shared/types/bill-values.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import type { BillFieldChange } from "../types/bill-change-candidate-values.ts";
import {
  assessCandidate,
  type BillCurrentValues,
  type CandidateState,
} from "./apply-change-candidates.ts";
import {
  BILL_CHANGE_FIELD_LABELS,
  formatChangeValue,
} from "./change-labels.ts";

/** 画面に出す候補の材料（repository が返す形のうち、使うところ）。 */
export type CandidateSource = {
  id: number;
  changes: BillFieldChange[];
  sourceUrl: string;
  detectedAt: string;
  resolvedAt: string | null;
  bill: BillCurrentValues & {
    number: number;
    publishStatus: BillPublishStatus;
  };
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
};

export type CandidateView = {
  id: number;
  billId: number;
  billNumber: string;
  billTitle: string;
  publishStatus: BillPublishStatus;
  state: CandidateState;
  sourceUrl: string;
  detectedAt: string;
  resolvedAt: string | null;
  changes: {
    field: BillFieldChange["field"];
    label: string;
    from: string;
    to: string;
    /** いまの議案の値（変更前と違うときだけ）。 */
    current: string | null;
  }[];
};

export type CandidateGroup = {
  sessionId: number;
  sessionName: string;
  candidates: CandidateView[];
  /** そのまま反映できる候補の数（反映済みとみなすものを含む）。 */
  applicable: number;
};

/** 候補を、画面に出す形にする（変更前・変更後を表示用の文にし、反映できるかを決める）。 */
export function toCandidateView(source: CandidateSource): CandidateView {
  const { bill } = source;
  return {
    id: source.id,
    billId: bill.id,
    billNumber: formatBillNumber({
      series: bill.numberSeries as BillNumberSeries,
      number: bill.number,
    }),
    billTitle: bill.title,
    publishStatus: bill.publishStatus,
    state: assessCandidate(source, bill),
    sourceUrl: source.sourceUrl,
    detectedAt: source.detectedAt,
    resolvedAt: source.resolvedAt,
    changes: source.changes.map((change) => {
      const current = bill[change.field];
      return {
        field: change.field,
        label: BILL_CHANGE_FIELD_LABELS[change.field],
        from: formatChangeValue(change.field, change.from),
        to: formatChangeValue(change.field, change.to),
        current:
          current === change.from
            ? null
            : formatChangeValue(change.field, current),
      };
    }),
  };
}

/** 判断待ちの候補を、会期ごとにまとめる。並びは渡した順（会期の新しい順、番号の順）。 */
export function groupCandidatesBySession(
  sources: CandidateSource[]
): CandidateGroup[] {
  const groups = new Map<number, CandidateGroup>();
  for (const source of sources) {
    const group = groups.get(source.session.id) ?? {
      sessionId: source.session.id,
      sessionName: formatAssemblySessionName(source.session),
      candidates: [],
      applicable: 0,
    };
    const view = toCandidateView(source);
    group.candidates.push(view);
    if (view.state === "ready" || view.state === "already_applied") {
      group.applicable += 1;
    }
    groups.set(source.session.id, group);
  }
  return [...groups.values()];
}
