import {
  PETITION_CHANGE_FIELDS,
  type PetitionChangeCandidateStatus,
  type PetitionChangeField,
  type PetitionFieldChange,
  type PetitionKind,
  type PetitionPublishStatus,
  type PetitionResult,
} from "#src/features/petitions/shared/types/petition-values.ts";
import type { ParsedPetition } from "../types/assembly-site-pages.ts";

/** DB にある請願・陳情のうち、取り込みの判断に使う列。 */
export type ExistingPetition = {
  id: number;
  sessionId: number;
  kind: PetitionKind;
  number: number;
  title: string;
  titleSetManually: boolean;
  result: PetitionResult | null;
  decidedOn: string | null;
  sourceUrl: string;
  publishStatus: PetitionPublishStatus;
};

export type ExistingPetitionCandidate = {
  id: number;
  petitionId: number;
  status: PetitionChangeCandidateStatus;
  changes: PetitionFieldChange[];
};

/** 取り込む請願・陳情。どの会期のものかは、呼び出し側が会期の ID に直して渡す。 */
export type IncomingPetition = Omit<ParsedPetition, "term"> & {
  sessionId: number;
};

export type NewPetitionValues = {
  sessionId: number;
  kind: PetitionKind;
  number: number;
  title: string;
  result: PetitionResult | null;
  decidedOn: string | null;
  sourceUrl: string;
};

export type PetitionUpdateValues = Partial<
  Pick<NewPetitionValues, "title" | "result" | "decidedOn">
>;

export type PetitionImportPlan = {
  /** 下書きとして作る請願・陳情。 */
  creates: NewPetitionValues[];
  /** 下書きの請願・陳情に、そのまま反映する変更。 */
  updates: { petitionId: number; values: PetitionUpdateValues }[];
  /** 公開済みの請願・陳情の「変更の候補」を新しく作る。 */
  candidateCreates: { petitionId: number; changes: PetitionFieldChange[] }[];
  /** 判断待ちの候補の中身を、いまの違いに置き換える。 */
  candidateUpdates: { candidateId: number; changes: PetitionFieldChange[] }[];
  /** 違いがなくなった、判断待ちの候補を消す。 */
  candidateDeletes: number[];
  /** 変更のなかったものの数。 */
  unchanged: number;
  /** このページから取り込んだのに、ページから消えたもの（DB からは消さない）。 */
  missing: { sessionId: number; kind: PetitionKind; number: number }[];
};

function petitionKey(petition: {
  sessionId: number;
  kind: PetitionKind;
  number: number;
}): string {
  return `${petition.sessionId}:${petition.kind}:${petition.number}`;
}

/**
 * 県議会サイトから読んだ事実と、DB の値を合わせて、あるべき値を決める。
 * - 管理者が手で直した件名（私人の名前を省いたときなど）は、読んだ件名で戻さない
 * - 審査の結果は、読んだ結果が空（審査中）なら DB の結果を残す。結果があれば、
 *   DB に結果がないか、DB の決まった日より後（同じ日を含む）のときだけ新しくする。
 *   継続審査になったものは、前の会期のページに「継続審査」、後の会期のページに
 *   最終の結果が載るので、どちらを後に読んでも、最後の結果が残るようにする
 */
function mergeFacts(
  existing: ExistingPetition,
  incoming: IncomingPetition
): Record<PetitionChangeField, string | null> {
  const takeIncoming =
    incoming.result !== null &&
    (existing.result === null ||
      existing.decidedOn === null ||
      (incoming.decidedOn !== null &&
        incoming.decidedOn >= existing.decidedOn));
  return {
    title: existing.titleSetManually ? existing.title : incoming.title,
    result: takeIncoming ? incoming.result : existing.result,
    decidedOn: takeIncoming ? incoming.decidedOn : existing.decidedOn,
  };
}

function diffFacts(
  existing: ExistingPetition,
  merged: Record<PetitionChangeField, string | null>
): PetitionFieldChange[] {
  return PETITION_CHANGE_FIELDS.filter(
    (field) => existing[field] !== merged[field]
  ).map((field) => ({ field, from: existing[field], to: merged[field] }));
}

function sameChanges(
  a: PetitionFieldChange[],
  b: PetitionFieldChange[]
): boolean {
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
 * 1ページ分の請願・陳情の取り込みの決まり（議案の planBillImport と同じ考え方）。
 * DB には触らず、何をするかだけを返す。
 * - DB にないもの → 下書きとして作る
 * - 下書きのもの → 読んだ内容で更新する（手で直した件名は上書きしない）
 * - 公開済みのもの → 書き換えず、違いを「変更の候補」として残す。
 *   判断待ちの候補は1件に1つまでで、違いが変われば置き換え、なくなれば消す。
 *   管理者が「反映しない」とした候補と同じ違いは、もう一度は候補にしない
 * - このページから取り込んだものがページから消えても、DB からは消さない（missing に返す）
 * 同じ入力でもう一度計画を立てると、何もしない計画になる。
 */
export function planPetitionImport(input: {
  pageUrl: string;
  incoming: IncomingPetition[];
  existingPetitions: ExistingPetition[];
  existingCandidates: ExistingPetitionCandidate[];
}): PetitionImportPlan {
  const plan: PetitionImportPlan = {
    creates: [],
    updates: [],
    candidateCreates: [],
    candidateUpdates: [],
    candidateDeletes: [],
    unchanged: 0,
    missing: [],
  };
  const existingByKey = new Map(
    input.existingPetitions.map((petition) => [petitionKey(petition), petition])
  );
  const seen = new Set<string>();

  for (const incoming of input.incoming) {
    const key = petitionKey(incoming);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const existing = existingByKey.get(key);
    if (!existing) {
      plan.creates.push({
        sessionId: incoming.sessionId,
        kind: incoming.kind,
        number: incoming.number,
        title: incoming.title,
        result: incoming.result,
        decidedOn: incoming.result === null ? null : incoming.decidedOn,
        sourceUrl: input.pageUrl,
      });
      continue;
    }

    const changes = diffFacts(existing, mergeFacts(existing, incoming));
    const candidates = input.existingCandidates.filter(
      (candidate) => candidate.petitionId === existing.id
    );
    const pending = candidates.find(
      (candidate) => candidate.status === "pending"
    );

    if (existing.publishStatus === "draft") {
      // 下書きに戻したものの、判断待ちの候補は要らなくなる（直接反映するため）。
      if (pending) {
        plan.candidateDeletes.push(pending.id);
      }
      if (changes.length === 0) {
        plan.unchanged += 1;
      } else {
        plan.updates.push({
          petitionId: existing.id,
          values: Object.fromEntries(
            changes.map((change) => [change.field, change.to])
          ),
        });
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
      plan.candidateCreates.push({ petitionId: existing.id, changes });
    } else if (sameChanges(pending.changes, changes)) {
      plan.unchanged += 1;
    } else {
      plan.candidateUpdates.push({ candidateId: pending.id, changes });
    }
  }

  for (const petition of input.existingPetitions) {
    if (
      petition.sourceUrl === input.pageUrl &&
      !seen.has(petitionKey(petition))
    ) {
      plan.missing.push({
        sessionId: petition.sessionId,
        kind: petition.kind,
        number: petition.number,
      });
    }
  }
  return plan;
}
