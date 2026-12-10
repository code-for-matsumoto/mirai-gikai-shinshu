import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import {
  toHalfWidthDigits,
  toIsoDate,
} from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  SessionSchedule,
  SessionTerm,
} from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { parseHtmlOutline } from "./html-outline.ts";

const HEADING_TERM = /（([^（）]+)）/;
const ROW_DATE = /^([0-9]+)月([0-9]+)日/;

/**
 * 日程の表の「11月26日」に年を補う。表には年がないので、会期の年を使い、
 * 会期の月より前の月なら翌年とする（11月定例会が1月にかかる場合）。
 */
function toScheduleDate(
  term: SessionTerm,
  month: number,
  day: number
): string | null {
  const year = month < term.month ? term.year + 1 : term.year;
  return toIsoDate(year, month, day);
}

/**
 * 会期日程のページから、開会日と閉会日を読む。
 * 日程の表で「開会」を含む行の日付を開会日、「閉会」を含む行の日付を閉会日とする。
 */
export function parseSchedulePage(html: string): ParseResult<SessionSchedule> {
  const items = parseHtmlOutline(html);
  const heading = items.find(
    (item) => item.type === "heading" && item.level === 1
  );
  const termText =
    heading?.type === "heading" ? HEADING_TERM.exec(heading.text)?.[1] : null;
  const term = termText ? parseAssemblySessionName(termText) : null;
  if (!term) {
    return unreadable(
      "heading_not_found",
      heading?.type === "heading" ? heading.text : "大見出しなし",
      "会期日程のページの大見出しに、会期の名前がない"
    );
  }

  let openedOn: string | null = null;
  let closedOn: string | null = null;
  let datedRows = 0;
  for (const item of items) {
    if (item.type !== "table") {
      continue;
    }
    for (const row of item.rows) {
      const first = toHalfWidthDigits(row[0]?.text ?? "").replace(/\s/g, "");
      const date = ROW_DATE.exec(first);
      if (!date) {
        continue;
      }
      datedRows += 1;
      const rowText = row.map((cell) => cell.text).join(" ");
      const isoDate = toScheduleDate(term, Number(date[1]), Number(date[2]));
      if (!isoDate) {
        return unreadable(
          "unreadable_row",
          rowText,
          "日程の表の日付が暦にない"
        );
      }
      if (openedOn === null && rowText.includes("開会")) {
        openedOn = isoDate;
      }
      if (rowText.includes("閉会")) {
        closedOn = isoDate;
      }
    }
    // 最初の日程の表だけを見る（後ろの表は委員会の審査日程）。
    if (datedRows > 0) {
      break;
    }
  }

  if (datedRows === 0) {
    return unreadable(
      "table_not_found",
      heading?.type === "heading" ? heading.text : "",
      "「11月26日」の形の日付で始まる行のある表がない"
    );
  }
  if (openedOn === null || closedOn === null) {
    return unreadable(
      "unreadable_row",
      heading?.type === "heading" ? heading.text : "",
      "日程の表に「開会」か「閉会」の行がない"
    );
  }
  return parsed({ term, openedOn, closedOn });
}
