import {
  toHalfWidthDigits,
  toIsoDate,
} from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { OutlineItem } from "./html-outline.ts";
import { normalizeSpace } from "./html-outline.ts";

/**
 * 名簿のページの文字を読むための小さな道具。
 * 名簿の氏名は、姓と名の間を全角の空白か `<span class="space_lft1">` であける
 * （html-outline.ts が半角の空白1つにそろえる）。
 */

/** 氏名を姓と名に分ける。空白がなければ（「グレート無茶」）、全体を姓とし、名は null。 */
export function splitPersonName(text: string): {
  family: string;
  given: string | null;
} {
  const normalized = normalizeSpace(text);
  const space = normalized.indexOf(" ");
  if (space === -1) {
    return { family: normalized, given: null };
  }
  return {
    family: normalized.slice(0, space),
    given: normalized.slice(space + 1).replace(/ /g, ""),
  };
}

/** 姓と名を、半角の空白1つでつなぐ（名がなければ姓だけ）。 */
export function joinPersonName(family: string, given: string | null): string {
  return given ? `${family} ${given}` : family;
}

/** 文の中の数（全角の数字を含む）を読む。読めなければ null。 */
export function readNumber(text: string): number | null {
  const match = /[0-9]+/.exec(toHalfWidthDigits(text));
  return match ? Number(match[0]) : null;
}

const UPDATED_ON =
  /更新日\s*[:：]\s*([0-9０-９]{4})年([0-9０-９]{1,2})月([0-9０-９]{1,2})日/;

/** ページの上の「更新日：2026年9月2日」を `YYYY-MM-DD` にする。なければ null。 */
export function findUpdatedOn(items: OutlineItem[]): string | null {
  for (const item of items) {
    if (item.type !== "text") {
      continue;
    }
    const match = UPDATED_ON.exec(item.text);
    if (match) {
      const [year, month, day] = match
        .slice(1)
        .map((part) => Number(toHalfWidthDigits(part)));
      return toIsoDate(year, month, day);
    }
  }
  return null;
}
