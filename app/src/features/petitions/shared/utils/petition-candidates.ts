import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  PetitionChangeField,
  PetitionFieldChange,
  PetitionKind,
  PetitionResult,
} from "../types/petition-values.ts";
import {
  PETITION_CHANGE_FIELD_LABELS,
  PETITION_PENDING_LABEL,
  PETITION_RESULT_LABELS,
} from "./petition-labels.ts";
import { formatPetitionNumber } from "./petition-number.ts";

/*
 * 請願・陳情の「変更の候補」を反映するときの決まり（議案の変更の候補と同じ考え方）。
 * DB には触らず、何をするかだけを返す。
 */

/** 反映の判断に使う、請願・陳情のいまの値。 */
export type PetitionCurrentValues = {
  id: number;
  title: string;
  result: PetitionResult | null;
  decidedOn: string | null;
};

/**
 * 候補の状態。
 * - ready: 反映できる
 * - already_applied: すでに「変更後」の値になっている（手で直した）。反映済みにする
 * - stale: いまの値が、候補の「変更前」と違う（だれかが先に手で直した）。反映しない
 * - invalid: 反映すると、決まり（結果のないものに決まった日はない、など）に反する
 */
export type PetitionCandidateState =
  | "ready"
  | "already_applied"
  | "stale"
  | "invalid";

function valuesAfter(
  current: PetitionCurrentValues,
  changes: PetitionFieldChange[]
): Record<PetitionChangeField, string | null> {
  const values: Record<PetitionChangeField, string | null> = {
    title: current.title,
    result: current.result,
    decidedOn: current.decidedOn,
  };
  for (const change of changes) {
    values[change.field] = change.to;
  }
  return values;
}

/** 候補を、いまの値と比べて、反映できるかを決める。 */
export function assessPetitionCandidate(
  changes: PetitionFieldChange[],
  current: PetitionCurrentValues
): PetitionCandidateState {
  if (changes.every((change) => current[change.field] === change.to)) {
    return "already_applied";
  }
  if (changes.some((change) => current[change.field] !== change.from)) {
    return "stale";
  }
  const after = valuesAfter(current, changes);
  if (
    after.title === null ||
    after.title.trim() === "" ||
    (after.result === null && after.decidedOn !== null)
  ) {
    return "invalid";
  }
  return "ready";
}

export type PetitionCandidateToApply = {
  id: number;
  petitionId: number;
  changes: PetitionFieldChange[];
};

/** 同じ書き換え（同じ変更前・変更後）をする候補の組。1つの文で書く。 */
export type PetitionCandidateGroup = {
  /** 書く値。 */
  values: Partial<Record<PetitionChangeField, string | null>>;
  /** 書く前に確かめる、いまの値（候補の「変更前」）。 */
  guards: Partial<Record<PetitionChangeField, string | null>>;
  petitionIds: number[];
  candidateIds: number[];
};

export type PetitionCandidateApplication = {
  groups: PetitionCandidateGroup[];
  /** すでに「変更後」の値になっている候補（反映済みにするだけ）。 */
  alreadyApplied: number[];
  stale: number[];
  invalid: number[];
};

/**
 * 候補をまとめて反映する計画。採決の日は、多くの請願・陳情が
 * 「結果なし → 採択、決まった日なし → 同じ日」になるので、同じ書き換えを1つの組にまとめる。
 * 1つの請願・陳情に候補は1つまで（判断待ちは1つまでのため）。
 */
export function planPetitionCandidateApplication(
  candidates: PetitionCandidateToApply[],
  currents: PetitionCurrentValues[]
): PetitionCandidateApplication {
  const currentById = new Map(currents.map((current) => [current.id, current]));
  const plan: PetitionCandidateApplication = {
    groups: [],
    alreadyApplied: [],
    stale: [],
    invalid: [],
  };
  const groups = new Map<string, PetitionCandidateGroup>();
  const seenPetitions = new Set<number>();
  for (const candidate of candidates) {
    const current = currentById.get(candidate.petitionId);
    if (!current || seenPetitions.has(candidate.petitionId)) {
      plan.stale.push(candidate.id);
      continue;
    }
    seenPetitions.add(candidate.petitionId);
    const state = assessPetitionCandidate(candidate.changes, current);
    if (state === "already_applied") {
      plan.alreadyApplied.push(candidate.id);
      continue;
    }
    if (state === "stale" || state === "invalid") {
      plan[state].push(candidate.id);
      continue;
    }
    const sorted = [...candidate.changes].sort((a, b) =>
      a.field.localeCompare(b.field)
    );
    const key = JSON.stringify(sorted);
    const group: PetitionCandidateGroup = groups.get(key) ?? {
      values: Object.fromEntries(
        sorted.map((change) => [change.field, change.to])
      ),
      guards: Object.fromEntries(
        sorted.map((change) => [change.field, change.from])
      ),
      petitionIds: [],
      candidateIds: [],
    };
    group.petitionIds.push(candidate.petitionId);
    group.candidateIds.push(candidate.id);
    groups.set(key, group);
  }
  plan.groups = [...groups.values()];
  return plan;
}

/** 候補の1つの列の、画面に出す形。 */
export type PetitionChangeView = {
  field: PetitionChangeField;
  label: string;
  from: string;
  to: string;
  /** いまの値が「変更前」と違うとき、いまの値。同じなら null。 */
  current: string | null;
};

/** 列の値を、画面に出す文字にする（結果は表示名、日付は和暦）。 */
export function formatPetitionFieldValue(
  field: PetitionChangeField,
  value: string | null
): string {
  if (value === null) {
    return field === "result" ? PETITION_PENDING_LABEL : "（なし）";
  }
  if (field === "result") {
    return PETITION_RESULT_LABELS[value as PetitionResult] ?? value;
  }
  if (field === "decidedOn") {
    return formatJapaneseDate(value);
  }
  return value;
}

/** 候補の変更を、画面に出す形にする。 */
export function toPetitionChangeViews(
  changes: PetitionFieldChange[],
  current: PetitionCurrentValues
): PetitionChangeView[] {
  return changes.map((change) => ({
    field: change.field,
    label: PETITION_CHANGE_FIELD_LABELS[change.field],
    from: formatPetitionFieldValue(change.field, change.from),
    to: formatPetitionFieldValue(change.field, change.to),
    current:
      current[change.field] === change.from
        ? null
        : formatPetitionFieldValue(change.field, current[change.field]),
  }));
}

/** 状態ごとの、管理画面に出す説明。そのまま反映できる候補には何も出さない。 */
export const PETITION_CANDIDATE_STATE_NOTES: Partial<
  Record<PetitionCandidateState, string>
> = {
  stale:
    "いまの値が「変更前」と違います（先に手で直されています）。上書きしないよう、反映できません。いまの値でよければ「反映しない」を選んでください。",
  invalid:
    "このまま反映すると、結果のないものに決まった日が入るなど、決まりに反します。請願・陳情の画面で直してください。",
  already_applied: "すでにこの値です。反映すると、判断済みになります。",
};

/** 管理画面に出す、判断待ちの候補の1件。 */
export type PetitionCandidateView = {
  id: number;
  petitionId: number;
  numberLabel: string;
  title: string;
  sourceUrl: string;
  state: PetitionCandidateState;
  changes: PetitionChangeView[];
};

/** 判断待ちの候補を、画面に出す形にする。 */
export function toPetitionCandidateView(candidate: {
  id: number;
  changes: PetitionFieldChange[];
  sourceUrl: string;
  petition: PetitionCurrentValues & { kind: PetitionKind; number: number };
}): PetitionCandidateView {
  return {
    id: candidate.id,
    petitionId: candidate.petition.id,
    numberLabel: formatPetitionNumber(candidate.petition),
    title: candidate.petition.title,
    sourceUrl: candidate.sourceUrl,
    state: assessPetitionCandidate(candidate.changes, candidate.petition),
    changes: toPetitionChangeViews(candidate.changes, candidate.petition),
  };
}
