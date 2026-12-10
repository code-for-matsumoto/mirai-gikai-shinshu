import type { Href } from "void/routes";

/** 文の中のリンク。サイト内のパスか、外部の URL。 */
export type RichTextLink = { text: string; href: Href };

/**
 * リンクを含められる短い文。文字列だけのときはそのまま書く。
 * リンクを含むときは、文字列とリンクを並べた配列にする。
 *
 * 例: ["詳しくは", { text: "編集方針", href: "/editorial-policy" }, "を見てください。"]
 */
export type RichText = string | readonly (string | RichTextLink)[];

/** サイトの外を指すリンクか。外部のリンクは Link ではなく a で開く。 */
export function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:)/.test(href);
}

/** リンクの文字も含めて、文の文字だけを取り出す。 */
export function richTextToPlain(text: RichText): string {
  if (typeof text === "string") {
    return text;
  }
  return text
    .map((part) => (typeof part === "string" ? part : part.text))
    .join("");
}

/** 文に含まれるリンクを、出てくる順に返す。 */
export function richTextLinks(text: RichText): RichTextLink[] {
  if (typeof text === "string") {
    return [];
  }
  return text.filter((part): part is RichTextLink => typeof part !== "string");
}
