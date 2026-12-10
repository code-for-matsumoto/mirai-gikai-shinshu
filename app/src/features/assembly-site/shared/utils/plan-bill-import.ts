import type {
  BillKind,
  BillNumberSeries,
  BillPublishStatus,
  BillResult,
  BillSubmitter,
} from "#src/features/bills/shared/types/bill-values.ts";
import { BILL_SUBMITTER_BY_SERIES } from "#src/features/bills/shared/types/bill-values.ts";
import type { ParsedBill } from "../types/assembly-site-pages.ts";
import {
  BILL_CHANGE_FIELDS,
  type BillChangeCandidateStatus,
  type BillChangeField,
  type BillFieldChange,
} from "../types/bill-change-candidate-values.ts";
import { classifyBillKind } from "./classify-bill-kind.ts";

/** DB にある議案のうち、取り込みの判断に使う列。 */
export type ExistingBill = {
  id: number;
  sessionId: number;
  numberSeries: BillNumberSeries;
  number: number;
  title: string;
  kind: BillKind;
  kindSetManually: boolean;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
  sourceUrl: string;
  publishStatus: BillPublishStatus;
};

export type ExistingCandidate = {
  id: number;
  billId: number;
  status: BillChangeCandidateStatus;
  changes: BillFieldChange[];
};

/** 取り込む議案。どの会期の議案かは、呼び出し側が会期の ID に直して渡す。 */
export type IncomingBill = Omit<ParsedBill, "term"> & { sessionId: number };

export type NewBillValues = {
  sessionId: number;
  numberSeries: BillNumberSeries;
  number: number;
  title: string;
  kind: BillKind;
  submitter: BillSubmitter;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
  sourceUrl: string;
};

export type BillUpdateValues = Partial<
  Pick<
    NewBillValues,
    | "title"
    | "kind"
    | "submittingCommittee"
    | "introducedOn"
    | "decidedOn"
    | "result"
  >
>;

export type BillImportPlan = {
  /** 下書きとして作る議案。 */
  creates: NewBillValues[];
  /** 下書きの議案に、そのまま反映する変更。 */
  updates: { billId: number; values: BillUpdateValues }[];
  /** 公開済みの議案の「変更の候補」を新しく作る。 */
  candidateCreates: { billId: number; changes: BillFieldChange[] }[];
  /** 判断待ちの候補の中身を、いまの違いに置き換える。 */
  candidateUpdates: { candidateId: number; changes: BillFieldChange[] }[];
  /** 違いがなくなった、判断待ちの候補を消す。 */
  candidateDeletes: number[];
  /** 変更のなかった議案の数。 */
  unchanged: number;
  /** このページから取り込んだのに、ページから消えた議案（DB からは消さない）。 */
  missing: {
    sessionId: number;
    numberSeries: BillNumberSeries;
    number: number;
  }[];
};

function billKey(bill: {
  sessionId: number;
  numberSeries: BillNumberSeries;
  number: number;
}): string {
  return `${bill.sessionId}:${bill.numberSeries}:${bill.number}`;
}

/**
 * 県議会サイトから読んだ事実と、DB の値を合わせて、あるべき値を決める。
 * - ページに書かれていない値（空）は、DB の値を残す
 * - 議決は、DB にある議決より後の日付のときだけ新しくする。継続審査になった議案は、
 *   前の会期のページに「継続審査」、後の会期のページに最終の結果が載るので、
 *   どちらを後に読んでも、最後の議決が残るようにする
 */
function mergeFacts(
  existing: ExistingBill,
  incoming: IncomingBill
): Record<BillChangeField, string | null> {
  const keepExistingDecision =
    incoming.decidedOn === null ||
    (existing.decidedOn !== null && existing.decidedOn > incoming.decidedOn);
  return {
    title: incoming.title,
    submittingCommittee:
      incoming.submittingCommittee ?? existing.submittingCommittee,
    introducedOn: incoming.introducedOn ?? existing.introducedOn,
    decidedOn: keepExistingDecision ? existing.decidedOn : incoming.decidedOn,
    result: keepExistingDecision ? existing.result : incoming.result,
  };
}

function diffFacts(
  existing: ExistingBill,
  merged: Record<BillChangeField, string | null>
): BillFieldChange[] {
  return BILL_CHANGE_FIELDS.filter(
    (field) => existing[field] !== merged[field]
  ).map((field) => ({ field, from: existing[field], to: merged[field] }));
}

function sameChanges(a: BillFieldChange[], b: BillFieldChange[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (change, index) =>
        change.field === b[index].field &&
        change.from === b[index].from &&
        change.to === b[index].to
    )
  );
}

/**
 * 1ページ分の議案の取り込みの決まり。DB には触らず、何をするかだけを返す。
 * - DB にない議案 → 下書きとして作る。種類は件名から判断する
 * - 下書きの議案 → 読んだ内容で更新する。管理者が手で直した種類は上書きしない
 * - 公開済みの議案 → 書き換えず、違いを「変更の候補」として残す。
 *   判断待ちの候補は1つの議案に1つまでで、違いが変われば置き換え、なくなれば消す。
 *   管理者が「反映しない」とした候補と同じ違いは、もう一度は候補にしない
 * - このページから取り込んだ議案がページから消えても、DB からは消さない（missing に返す）
 * 同じ入力でもう一度計画を立てると、何もしない計画になる。
 */
export function planBillImport(input: {
  pageUrl: string;
  incoming: IncomingBill[];
  existingBills: ExistingBill[];
  existingCandidates: ExistingCandidate[];
}): BillImportPlan {
  const plan: BillImportPlan = {
    creates: [],
    updates: [],
    candidateCreates: [],
    candidateUpdates: [],
    candidateDeletes: [],
    unchanged: 0,
    missing: [],
  };
  const existingByKey = new Map(
    input.existingBills.map((bill) => [billKey(bill), bill])
  );
  const seen = new Set<string>();

  for (const incoming of input.incoming) {
    const key = billKey(incoming);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const existing = existingByKey.get(key);
    if (!existing) {
      plan.creates.push({
        sessionId: incoming.sessionId,
        numberSeries: incoming.numberSeries,
        number: incoming.number,
        title: incoming.title,
        kind: classifyBillKind(incoming.title),
        submitter: BILL_SUBMITTER_BY_SERIES[incoming.numberSeries],
        submittingCommittee:
          incoming.numberSeries === "committee"
            ? incoming.submittingCommittee
            : null,
        introducedOn: incoming.introducedOn,
        decidedOn: incoming.decidedOn,
        result: incoming.result,
        sourceUrl: input.pageUrl,
      });
      continue;
    }

    const merged = mergeFacts(existing, incoming);
    if (existing.numberSeries !== "committee") {
      merged.submittingCommittee = existing.submittingCommittee;
    }
    const changes = diffFacts(existing, merged);
    const candidates = input.existingCandidates.filter(
      (candidate) => candidate.billId === existing.id
    );
    const pending = candidates.find(
      (candidate) => candidate.status === "pending"
    );

    if (existing.publishStatus === "draft") {
      const values: BillUpdateValues = Object.fromEntries(
        changes.map((change) => [change.field, change.to])
      );
      const kind = classifyBillKind(merged.title ?? existing.title);
      if (!existing.kindSetManually && kind !== existing.kind) {
        values.kind = kind;
      }
      // 下書きに戻した議案の、判断待ちの候補は要らなくなる（直接反映するため）。
      if (pending) {
        plan.candidateDeletes.push(pending.id);
      }
      if (Object.keys(values).length === 0) {
        plan.unchanged += 1;
      } else {
        plan.updates.push({ billId: existing.id, values });
      }
      continue;
    }

    const dismissed = candidates.some(
      (candidate) =>
        candidate.status === "dismissed" &&
        sameChanges(candidate.changes, changes)
    );
    if (changes.length === 0 || dismissed) {
      if (pending) {
        plan.candidateDeletes.push(pending.id);
      }
      plan.unchanged += 1;
    } else if (!pending) {
      plan.candidateCreates.push({ billId: existing.id, changes });
    } else if (sameChanges(pending.changes, changes)) {
      plan.unchanged += 1;
    } else {
      plan.candidateUpdates.push({ candidateId: pending.id, changes });
    }
  }

  for (const bill of input.existingBills) {
    if (bill.sourceUrl === input.pageUrl && !seen.has(billKey(bill))) {
      plan.missing.push({
        sessionId: bill.sessionId,
        numberSeries: bill.numberSeries,
        number: bill.number,
      });
    }
  }
  return plan;
}
