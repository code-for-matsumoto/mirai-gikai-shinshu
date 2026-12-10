import { PETITION_KINDS, type PetitionKind } from "../types/petition-values.ts";
import { PETITION_NUMBER_PREFIXES } from "./petition-labels.ts";

/** 区分と受理番号の組。 */
export type PetitionNumber = { kind: PetitionKind; number: number };

/** 受理番号の表示（「請第16号」「陳第740号」）。 */
export function formatPetitionNumber(item: PetitionNumber): string {
  return `${PETITION_NUMBER_PREFIXES[item.kind]}第${item.number}号`;
}

/**
 * 「請第16号」「陳第 733号」のような受理番号を読む。読めなければ null。
 * 県議会のページには、全角の数字や、番号の前の空白が入ることがある。
 */
export function parsePetitionNumber(text: string): PetitionNumber | null {
  const match = /^(請|陳)第([0-9]+)号$/.exec(
    text.normalize("NFKC").replace(/\s+/g, "")
  );
  if (!match) {
    return null;
  }
  const kind = PETITION_KINDS.find(
    (value) => PETITION_NUMBER_PREFIXES[value] === match[1]
  );
  const number = Number(match[2]);
  if (!kind || !Number.isSafeInteger(number) || number < 1) {
    return null;
  }
  return { kind, number };
}

/** 区分を、表示の並び（請願 → 陳情）と同じ順に比べる。 */
export function comparePetitionNumbers(
  a: PetitionNumber,
  b: PetitionNumber
): number {
  return (
    PETITION_KINDS.indexOf(a.kind) - PETITION_KINDS.indexOf(b.kind) ||
    a.number - b.number
  );
}
