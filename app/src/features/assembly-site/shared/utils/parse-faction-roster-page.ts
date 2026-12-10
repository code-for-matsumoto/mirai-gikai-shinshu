import { parseJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  FactionRosterPage,
  ParsedFaction,
  ParsedFactionMember,
} from "../types/roster-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { type OutlineCell, parseHtmlOutline } from "./html-outline.ts";
import { joinPersonName, readNumber, splitPersonName } from "./roster-text.ts";

/** 表の最初の行の「自由民主党県議団（24人）」。後ろに会派のサイトのリンクの文字が続くことがある。 */
const FACTION_HEADING = /^(\S+?)\s*（\s*([0-9０-９]+)\s*人\s*）/;
/** ページの上の「令和8年8月12日現在」。 */
const AS_OF =
  /((?:令和|平成)\s*[0-9０-９元]+\s*年\s*[0-9０-９]+\s*月\s*[0-9０-９]+\s*日)\s*現在/;
/** 役職の欄の「－」（役職なし）。 */
const NO_ROLE = /^[-－ー―‐]*$/;

function readRole(text: string): string | null {
  const role = text.trim();
  return NO_ROLE.test(role) ? null : role.split(" ").join("・");
}

function readMember(row: OutlineCell[]): ParsedFactionMember | null | "bad" {
  const cells = row.filter((cell) => cell.text.length > 0);
  if (cells.length === 0) {
    return null;
  }
  if (cells.length > 2) {
    return "bad";
  }
  const nameCell = cells.at(-1) as OutlineCell;
  const { family, given } = splitPersonName(nameCell.text);
  return {
    name: joinPersonName(family, given),
    role: cells.length === 2 ? readRole(cells[0].text) : null,
  };
}

/**
 * 党派別議員名簿のページを読む。会派ごとの表の、最初の行が「会派の名前（人数）」、
 * 続く行が「役職・氏名」（無所属の表は氏名だけ）。
 * 会派のサイトへのリンクは読まない。
 */
export function parseFactionRosterPage(
  html: string
): ParseResult<FactionRosterPage> {
  const items = parseHtmlOutline(html);
  let asOf: string | null = null;
  for (const item of items) {
    const match = item.type === "text" ? AS_OF.exec(item.text) : null;
    if (match) {
      asOf = parseJapaneseDate(match[1]);
      break;
    }
  }
  if (!asOf) {
    return unreadable(
      "heading_not_found",
      "「令和8年8月12日現在」の形の日付",
      "党派別議員名簿の時点（〇年〇月〇日現在）が見つからない"
    );
  }

  const factions: ParsedFaction[] = [];
  for (const item of items) {
    if (item.type !== "table" || item.rows.length === 0) {
      continue;
    }
    const heading = FACTION_HEADING.exec(item.rows[0][0]?.text ?? "");
    if (!heading) {
      continue;
    }
    const members: ParsedFactionMember[] = [];
    for (const row of item.rows.slice(1)) {
      const member = readMember(row);
      if (member === "bad") {
        return unreadable(
          "unreadable_row",
          row.map((cell) => cell.text).join(" | "),
          `「${heading[1]}」の表の行を、役職と氏名として読めない`
        );
      }
      if (member) {
        members.push(member);
      }
    }
    factions.push({
      name: heading[1],
      listedCount: readNumber(heading[2]) ?? 0,
      members,
    });
  }
  if (factions.length === 0) {
    return unreadable(
      "table_not_found",
      "「〇〇（〇人）」で始まる表",
      "党派別議員名簿の表が見つからない"
    );
  }
  return parsed({ asOf, factions });
}
