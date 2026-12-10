import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import type {
  BillListKind,
  SessionPage,
} from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { parseHtmlOutline, resolveLink } from "./html-outline.ts";

/** リンクの文字の書き出しで、辿る先を見分ける。 */
const LINK_PREFIXES: {
  prefix: string;
  kind: BillListKind | "schedule" | "petitions" | "questions";
}[] = [
  { prefix: "知事提出議案", kind: "governor" },
  { prefix: "専決処分報告", kind: "report" },
  { prefix: "議員提出議案", kind: "member" },
  { prefix: "委員会提出議案", kind: "committee" },
  { prefix: "会期日程", kind: "schedule" },
  { prefix: "請願・陳情", kind: "petitions" },
  { prefix: "発言通告", kind: "questions" },
];

/**
 * 会期のページ（令和8年11月定例会）から、議案の一覧・会期日程・請願・陳情・発言通告へのリンクを読む。
 * 会期の名前は、最初の大見出しから読む。読めなければ、ページの形が変わったとみなす。
 * リンクが1つもないのは、議案がまだ公表されていない会期としてありうるので、失敗にしない。
 */
export function parseSessionPage(
  html: string,
  pageUrl: string
): ParseResult<SessionPage> {
  const items = parseHtmlOutline(html);
  const heading = items.find(
    (item) => item.type === "heading" && item.level === 1
  );
  const term =
    heading?.type === "heading" ? parseAssemblySessionName(heading.text) : null;
  if (!term) {
    return unreadable(
      "heading_not_found",
      heading?.type === "heading" ? heading.text : "大見出しなし",
      "会期のページの大見出しが「令和8年11月定例会」の形でない"
    );
  }

  let schedulePageUrl: string | null = null;
  let petitionListPageUrl: string | null = null;
  let questionNoticePageUrl: string | null = null;
  const billListPages: SessionPage["billListPages"] = [];
  for (const item of items) {
    if (item.type !== "link" || item.href.startsWith("#")) {
      continue;
    }
    const matched = LINK_PREFIXES.find(({ prefix }) =>
      item.text.startsWith(prefix)
    );
    const url = matched ? resolveLink(item.href, pageUrl) : null;
    if (!matched || !url) {
      continue;
    }
    if (matched.kind === "schedule") {
      schedulePageUrl ??= url;
    } else if (matched.kind === "petitions") {
      petitionListPageUrl ??= url;
    } else if (matched.kind === "questions") {
      questionNoticePageUrl ??= url;
    } else if (!billListPages.some((page) => page.url === url)) {
      billListPages.push({ kind: matched.kind, url });
    }
  }
  return parsed({
    term,
    schedulePageUrl,
    billListPages,
    petitionListPageUrl,
    questionNoticePageUrl,
  });
}
