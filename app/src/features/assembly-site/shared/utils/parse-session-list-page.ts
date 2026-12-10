import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import type { ListedSession } from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { parseHtmlOutline, resolveLink } from "./html-outline.ts";

/**
 * 「定例会等の状況」のページから、会期の名前と、そのページへのリンクを読む。
 * リンクの文字が「令和8年11月定例会」の形のものだけを拾う（URL の形は見ない）。
 * 1つも見つからなければ、ページの形が変わったとみなす。
 */
export function parseSessionListPage(
  html: string,
  pageUrl: string
): ParseResult<ListedSession[]> {
  const sessions: ListedSession[] = [];
  const seen = new Set<string>();
  for (const item of parseHtmlOutline(html)) {
    if (item.type !== "link" || item.href.startsWith("#")) {
      continue;
    }
    const term = parseAssemblySessionName(item.text);
    const url = resolveLink(item.href, pageUrl);
    if (!term || !url) {
      continue;
    }
    const key = `${term.kind}-${term.year}-${term.month}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    sessions.push({ term, url });
  }
  if (sessions.length === 0) {
    return unreadable(
      "links_not_found",
      "定例会等の状況",
      "「令和8年11月定例会」の形のリンクが1つもない"
    );
  }
  return parsed(sessions);
}
