import type { ShareImageCard } from "../types/share-image-card.ts";

/*
 * ページのデータから、共有用の画像の中身を作る。
 * 画像の応答（routes/og/）と、ページの head（og:image:alt）の両方で使う。
 * 議決の結果・件数のように、あとで変わる値は入れない（share-image-card.ts）。
 */

/** 長野県議会の議案。 */
export function billShareImageCard(
  session: { name: string },
  bill: { numberLabel: string; title: string }
): ShareImageCard {
  return {
    eyebrow: `${session.name} ${bill.numberLabel}`,
    title: bill.title,
  };
}

/** 会期（定例会・臨時会）。 */
export function sessionShareImageCard(session: {
  name: string;
  numberLabel: string | null;
}): ShareImageCard {
  return {
    eyebrow: session.numberLabel
      ? `長野県議会 ${session.numberLabel}`
      : "長野県議会",
    title: `${session.name}の議案`,
  };
}
