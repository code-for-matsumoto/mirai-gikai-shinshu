import type { PetitionKind } from "../types/petition-values.ts";
import type { PetitionNumber } from "./petition-number.ts";

/**
 * 請願・陳情の URL に使う識別子（`sei-16`・`chin-740`）。
 * 会期の中で請願・陳情を一意に決める「区分・受理番号」から作る。
 * DB の id は取り込みをやり直すと変わるので、URL には使わない。
 * 区分は、受理番号の頭の字（請・陳）の読みで書く。
 */
const SLUG_PREFIXES: Record<PetitionKind, string> = {
  seigan: "sei",
  chinjo: "chin",
};

export function formatPetitionSlug(item: PetitionNumber): string {
  return `${SLUG_PREFIXES[item.kind]}-${item.number}`;
}

const SLUG_PATTERN = /^([a-z]+)-([1-9][0-9]*)$/;

/** 請願・陳情の識別子を、区分と受理番号に戻す。読めなければ null。 */
export function parsePetitionSlug(slug: string): PetitionNumber | null {
  const match = SLUG_PATTERN.exec(slug);
  if (!match) {
    return null;
  }
  const kind = (Object.keys(SLUG_PREFIXES) as PetitionKind[]).find(
    (value) => SLUG_PREFIXES[value] === match[1]
  );
  const number = Number(match[2]);
  if (kind === undefined || !Number.isSafeInteger(number)) {
    return null;
  }
  return { kind, number };
}
