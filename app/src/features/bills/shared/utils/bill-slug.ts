import {
  BILL_NUMBER_SERIES,
  type BillNumberSeries,
} from "../types/bill-values.ts";
import type { NumberedItem } from "./bill-number.ts";

/**
 * 議案の URL に使う識別子（`governor-1`・`report-3`・`member-2`・`committee-1`）。
 * 会期の中で議案を一意に決める「番号の区分・連番」から作る。
 * DB の id は取り込みをやり直すと変わるので、URL には使わない。
 * 区分は、番号の頭の字（報・議・委）ではなく、値の名前（英字）で書く。
 */
export function formatBillSlug(item: NumberedItem<BillNumberSeries>): string {
  return `${item.series}-${item.number}`;
}

const SLUG_PATTERN = /^([a-z]+)-([1-9][0-9]*)$/;

/** 議案の識別子を、区分と連番に戻す。読めなければ null。 */
export function parseBillSlug(
  slug: string
): NumberedItem<BillNumberSeries> | null {
  const match = SLUG_PATTERN.exec(slug);
  if (!match) {
    return null;
  }
  const series = BILL_NUMBER_SERIES.find((value) => value === match[1]);
  const number = Number(match[2]);
  if (series === undefined || !Number.isSafeInteger(number)) {
    return null;
  }
  return { series, number };
}
