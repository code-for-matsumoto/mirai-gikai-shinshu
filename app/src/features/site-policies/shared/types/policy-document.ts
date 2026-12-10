import type { Href } from "void/routes";
import type { RichText } from "#src/lib/rich-text.ts";

/**
 * 文面のかたまり。段落か箇条書き。
 *
 * tentative は、運営者がまだ決めていない内容に付ける印。
 * 案の表示（LEGAL_PAGES_ARE_DRAFT）を出している間は、画面に「確認中」と出す。
 * 決まったら印を外す。案の表示を外すときは、印が1つも残っていてはいけない
 * （policy-documents.test.ts で確かめる）。
 */
export type PolicyBlock =
  | { type: "paragraph"; text: RichText; tentative?: true }
  | {
      type: "list";
      items: readonly RichText[];
      ordered?: true;
      tentative?: true;
    };

/** h3 の見出しを持つ小さな節。 */
export type PolicySubsection = {
  heading: string;
  blocks: readonly PolicyBlock[];
};

/** h2 の見出しを持つ節。id はページ内リンク（#id）に使う。英小文字・数字・ハイフンだけ。 */
export type PolicySection = {
  id: string;
  heading: string;
  blocks: readonly PolicyBlock[];
  subsections?: readonly PolicySubsection[];
};

/** 規約・方針のページ1つ分の文面。 */
export type PolicyDocument = {
  path: Href;
  /** h1 と、ページのタイトル。 */
  title: string;
  /** 検索結果や共有のときに出す説明。 */
  description: string;
  /** ほかのページからリンクするときに添える、短い説明。 */
  summary: string;
  /** h1 のすぐ下に出す、ページの要約。 */
  lead: readonly PolicyBlock[];
  sections: readonly PolicySection[];
};

/** 訂正の履歴の1件。 */
export type Correction = {
  /** 訂正した日。`YYYY-MM-DD`。 */
  date: string;
  /** 訂正したページ。 */
  pagePath: Href;
  /** 訂正したページの名前。 */
  pageTitle: string;
  /** どこを、どう直したか。 */
  summary: string;
  /** なぜ直したか（指摘を受けた、資料を読み違えた など）。 */
  reason: string;
};
