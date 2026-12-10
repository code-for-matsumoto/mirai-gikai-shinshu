import { z } from "zod";
import type { PublishChecklistItem } from "../data/publish-checklist.ts";

/** フォームで、確かめる項目のチェックボックスに付ける名前（`checklist[]`）の、一番上の階層。 */
export const CHECKLIST_FIELD = "checklist";

export const CHECKLIST_INCOMPLETE_MESSAGE =
  "公開の前に確かめる項目の、すべてにチェックしてください";

/** チェックした項目の番号（文字列の配列）。1つだけ・なしで送られても配列にする。 */
export const checkedNumbersSchema = z.preprocess(
  (value) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value],
  z.array(z.string())
);

/** 確かめる項目のすべての番号が、チェックした番号に入っているか。 */
export function hasCheckedAll(
  checked: readonly string[],
  items: readonly PublishChecklistItem[]
): boolean {
  return items.every((item) => checked.includes(String(item.number)));
}

/** 画面のチェックボックスに出す形（値は番号、文の前に「1. 事実:」）。 */
export function toChecklistOptions(
  items: readonly PublishChecklistItem[]
): { value: string; prefix: string; text: string }[] {
  return items.map((item) => ({
    value: String(item.number),
    prefix: `${item.number}. ${item.category}:`,
    text: item.text,
  }));
}

/**
 * 確かめる項目のチェックの欄。items のすべてにチェックしていないと通さない。
 * 画面ではチェックするまでボタンを押せないが、サーバーでも確かめる
 * （画面の JavaScript が動かないまま送られたときや、古い画面から送られたとき）。
 */
export function checklistFieldSchema(items: readonly PublishChecklistItem[]) {
  return checkedNumbersSchema.refine(
    (checked) => hasCheckedAll(checked, items),
    { error: CHECKLIST_INCOMPLETE_MESSAGE }
  );
}
