import type { CommitteeRole } from "#src/features/roster/shared/types/roster-values.ts";
import type {
  CommitteeRosterPage,
  ParsedCommittee,
  ParsedCommitteeMember,
} from "../types/roster-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { parseHtmlOutline } from "./html-outline.ts";
import {
  findUpdatedOn,
  joinPersonName,
  readNumber,
  splitPersonName,
} from "./roster-text.ts";

/** 「総務企画警察委員会（定数10）」の見出し。 */
const COMMITTEE_HEADING = /^(\S+委員会)\s*（\s*定数\s*([0-9０-９]+)\s*）$/;
/** 委員の欄の「宮下　克彦（自）」。区切り（、）が抜けていることがあるので、括弧で区切る。 */
const MEMBER = /([^、，,（）\s][^、，,（）]*?)\s*（\s*[^（）]+?\s*）/g;
/** 表の下の「欠員１」。 */
const VACANCY = /欠員\s*([0-9０-９]+)/;

const ROLES: Record<string, CommitteeRole> = {
  委員長: "chair",
  副委員長: "vice_chair",
  委員: "member",
};

/**
 * 委員会別議員名簿のページを読む。委員会ごとに、見出し（名前と定数）・
 * 役職と氏名の表・欠員の注記が並ぶ。氏名の後ろの括弧（会派の略称）は使わない
 * （会派の所属は党派別議員名簿から読む）。
 */
export function parseCommitteeRosterPage(
  html: string
): ParseResult<CommitteeRosterPage> {
  const items = parseHtmlOutline(html);
  const committees: ParsedCommittee[] = [];
  let current: ParsedCommittee | null = null;
  let tableRead = false;

  for (const item of items) {
    if (item.type === "heading") {
      if (current && !tableRead) {
        return unreadable(
          "table_not_found",
          current.name,
          "委員会の見出しの下に、委員の表がない"
        );
      }
      const heading = COMMITTEE_HEADING.exec(item.text);
      current = heading
        ? {
            name: heading[1],
            seats: readNumber(heading[2]) ?? 0,
            vacancies: 0,
            members: [],
          }
        : null;
      tableRead = false;
      if (current) {
        committees.push(current);
      }
      continue;
    }
    if (!current) {
      continue;
    }
    if (item.type === "table" && !tableRead) {
      tableRead = true;
      for (const row of item.rows) {
        const cells = row.filter((cell) => cell.text.length > 0);
        if (cells.length === 0) {
          continue;
        }
        const role = ROLES[cells[0].text.replace(/\s/g, "")];
        const names = cells
          .slice(1)
          .flatMap((cell) => [...cell.text.matchAll(MEMBER)])
          .map((match): ParsedCommitteeMember => {
            const { family, given } = splitPersonName(match[1]);
            return { name: joinPersonName(family, given), role };
          });
        if (!role || cells.length < 2 || names.length === 0) {
          return unreadable(
            "unreadable_row",
            `${current.name}: ${cells.map((cell) => cell.text).join(" | ")}`,
            "委員会の表の行を、役職と「氏名（会派）」として読めない"
          );
        }
        current.members.push(...names);
      }
      continue;
    }
    if (item.type === "text") {
      const vacancy = VACANCY.exec(item.text);
      if (vacancy) {
        current.vacancies = readNumber(vacancy[1]) ?? 0;
      }
    }
  }
  if (current && !tableRead) {
    return unreadable(
      "table_not_found",
      current.name,
      "委員会の見出しの下に、委員の表がない"
    );
  }
  if (committees.length === 0) {
    return unreadable(
      "heading_not_found",
      "「〇〇委員会（定数〇）」の見出し",
      "委員会別議員名簿の見出しが見つからない"
    );
  }
  return parsed({ updatedOn: findUpdatedOn(items), committees });
}
