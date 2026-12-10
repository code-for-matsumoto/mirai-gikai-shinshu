import {
  BILL_NUMBER_SERIES,
  type BillNumberSeries,
} from "../types/bill-values.ts";

export type NumberedItem<S extends string> = { series: S; number: number };

export type NumberCodec<S extends string> = {
  /** 「議第3号」の形にする。 */
  format: (item: NumberedItem<S>) => string;
  /** 「議第3号」を区分と連番に分ける。読めなければ null。 */
  parse: (text: string) => NumberedItem<S> | null;
};

const NUMBER_PATTERN = /^(.*)第([0-9]+)号$/;

function toHalfWidthDigits(text: string): string {
  return text.replace(/[０-９]/g, (digit) =>
    String.fromCharCode(digit.charCodeAt(0) - 0xfee0)
  );
}

/**
 * 「<頭の字>第N号」の番号を組み立てる・読み取る関数を作る。
 * 頭の字は区分ごとに渡す（知事提出議案のように頭の字がないものは空文字）。
 * 請願（請第N号）・陳情（陳第N号）も、区分と頭の字を渡せば同じ形で扱える。
 */
export function createNumberCodec<S extends string>(
  prefixes: Record<S, string>
): NumberCodec<S> {
  const seriesByPrefix = new Map<string, S>();
  for (const [series, prefix] of Object.entries(prefixes) as [S, string][]) {
    if (seriesByPrefix.has(prefix)) {
      throw new Error(`番号の頭の字「${prefix}」が重複している`);
    }
    seriesByPrefix.set(prefix, series);
  }

  return {
    format: ({ series, number }) => `${prefixes[series]}第${number}号`,
    parse: (text) => {
      const normalized = toHalfWidthDigits(text).replace(/\s/g, "");
      const match = NUMBER_PATTERN.exec(normalized);
      if (!match) {
        return null;
      }
      const series = seriesByPrefix.get(match[1]);
      const number = Number(match[2]);
      if (series === undefined || number < 1) {
        return null;
      }
      return { series, number };
    },
  };
}

/** 議案の番号の頭の字。 */
export const BILL_NUMBER_PREFIXES: Record<BillNumberSeries, string> = {
  governor: "",
  report: "報",
  member: "議",
  committee: "委",
};

const billNumberCodec = createNumberCodec(BILL_NUMBER_PREFIXES);

/** 議案の番号を「第12号」「報第1号」「議第3号」「委第1号」の形にする。 */
export function formatBillNumber(item: NumberedItem<BillNumberSeries>): string {
  return billNumberCodec.format(item);
}

/** 「第12号」「議第3号」などを、区分と連番に分ける。読めなければ null。 */
export function parseBillNumber(
  text: string
): NumberedItem<BillNumberSeries> | null {
  return billNumberCodec.parse(text);
}

/**
 * 議案を、県議会のページと同じ順（知事提出 → 報告 → 議員提出 → 委員会提出、
 * 区分の中は連番の順）に並べるための比較関数。
 */
export function compareBillNumbers(
  a: NumberedItem<BillNumberSeries>,
  b: NumberedItem<BillNumberSeries>
): number {
  const seriesOrder =
    BILL_NUMBER_SERIES.indexOf(a.series) - BILL_NUMBER_SERIES.indexOf(b.series);
  return seriesOrder !== 0 ? seriesOrder : a.number - b.number;
}
