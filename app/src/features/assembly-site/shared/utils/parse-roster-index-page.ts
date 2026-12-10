import type { RosterIndexPage } from "../types/roster-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { parseHtmlOutline, resolveLink } from "./html-outline.ts";

/** リンクの文字で、辿る先を見分ける。 */
const LINK_TEXTS = {
  factionRosterUrl: "党派別議員名簿",
  districtRosterUrl: "選挙区別議員名簿",
  committeeRosterUrl: "委員会別議員名簿",
} as const satisfies Record<keyof RosterIndexPage, string>;

/**
 * 「議員の紹介」のページから、党派別・選挙区別・委員会別の名簿へのリンクを読む。
 * 3つのどれかが見つからなければ、ページの形が変わったとみなす。
 */
export function parseRosterIndexPage(
  html: string,
  pageUrl: string
): ParseResult<RosterIndexPage> {
  const links = parseHtmlOutline(html).filter(
    (item) => item.type === "link" && !item.href.startsWith("#")
  );
  const found: Partial<RosterIndexPage> = {};
  for (const [key, text] of Object.entries(LINK_TEXTS) as [
    keyof RosterIndexPage,
    string,
  ][]) {
    for (const link of links) {
      if (link.type !== "link" || link.text.replace(/\s/g, "") !== text) {
        continue;
      }
      const url = resolveLink(link.href, pageUrl);
      if (url) {
        found[key] = url;
        break;
      }
    }
    if (!found[key]) {
      return unreadable(
        "links_not_found",
        text,
        `「議員の紹介」のページに「${text}」へのリンクがない`
      );
    }
  }
  return parsed(found as RosterIndexPage);
}
