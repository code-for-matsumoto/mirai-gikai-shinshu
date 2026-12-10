import { parseJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  DistrictRosterPage,
  ParsedDistrict,
} from "../types/roster-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import {
  type OutlineCell,
  type OutlineItem,
  parseHtmlOutline,
  resolveLink,
  toTableGrid,
} from "./html-outline.ts";
import { findUpdatedOn, readNumber, splitPersonName } from "./roster-text.ts";

/** ページの下の「自民党・・・自由民主党県議団」。 */
const SHORT_NAME = /^(\S+?)\s*[・･]{2,}\s*(\S+)$/;
/** 「（任期：令和5年4月30日～令和9年4月29日）」 */
const TERM =
  /任期\s*[:：]\s*((?:令和|平成)[^～〜~]+?日)\s*[～〜~]\s*((?:令和|平成)[^）)]+?日)/;
/** ページの中のアンカーの名前として使える形。 */
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

function compact(text: string): string {
  return text.replace(/\s/g, "");
}

type Columns = {
  district: number;
  seats: number;
  name: number;
  kana: number;
  faction: number;
};

/** 見出しの行から列の位置を決める。連絡先の列は使わないので探さない。 */
function findColumns(
  row: (OutlineCell | undefined)[] | undefined
): Columns | null {
  if (!row) {
    return null;
  }
  const find = (word: string) => {
    const index = row.findIndex((cell) => compact(cell?.text ?? "") === word);
    return index === -1 ? null : index;
  };
  const columns = {
    district: find("選挙区"),
    seats: find("定数"),
    name: find("氏名"),
    kana: find("ふりがな"),
    faction: find("所属党派"),
  };
  return Object.values(columns).every((index) => index !== null)
    ? (columns as Columns)
    : null;
}

/** 選挙区の名前から、ページの上の目次のリンクのアンカー（`#naganosi`）を引く表を作る。 */
function districtAnchors(items: OutlineItem[]): Map<string, string> {
  const anchors = new Map<string, string>();
  for (const item of items) {
    if (item.type === "link" && item.href.startsWith("#")) {
      const slug = item.href.slice(1).toLowerCase();
      const name = compact(item.text);
      if (name.length > 0 && SLUG.test(slug) && !anchors.has(name)) {
        anchors.set(name, slug);
      }
    }
  }
  return anchors;
}

function sameHostLink(cell: OutlineCell, pageUrl: string): string | null {
  const href = cell.links[0]?.href;
  const url = href ? resolveLink(href, pageUrl) : null;
  return url && new URL(url).host === new URL(pageUrl).host ? url : null;
}

/**
 * 選挙区別議員名簿のページを読む。表は、選挙区と定数のセルが縦につながっている
 * （rowspan）ので、格子に広げてから読む。
 * 「郵便番号・連絡場所」の列（議員の連絡先）は読まない。
 */
export function parseDistrictRosterPage(
  html: string,
  pageUrl: string
): ParseResult<DistrictRosterPage> {
  const items = parseHtmlOutline(html);
  let grid: (OutlineCell | undefined)[][] | null = null;
  let columns: Columns | null = null;
  for (const item of items) {
    if (item.type !== "table") {
      continue;
    }
    const candidate = toTableGrid(item.rows);
    const headerIndex = candidate.findIndex((row) => findColumns(row));
    if (headerIndex !== -1) {
      columns = findColumns(candidate[headerIndex]);
      grid = candidate.slice(headerIndex + 1);
      break;
    }
  }
  if (!grid || !columns) {
    return unreadable(
      "table_not_found",
      "「選挙区・定数・氏名・ふりがな・所属党派」の列がある表",
      "選挙区別議員名簿の表が見つからない"
    );
  }

  const anchors = districtAnchors(items);
  const districts: ParsedDistrict[] = [];
  const seenNameCells = new Set<OutlineCell>();
  for (const row of grid) {
    const nameCell = row[columns.name];
    if (
      !nameCell ||
      nameCell.text.length === 0 ||
      seenNameCells.has(nameCell)
    ) {
      continue;
    }
    seenNameCells.add(nameCell);
    const districtCell = row[columns.district];
    const districtName = districtCell?.text ?? "";
    const where = `${districtName} ${nameCell.text}`;
    let district = districts.at(-1);
    if (!district || district.name !== districtName) {
      const slug = anchors.get(compact(districtName));
      const seats = readNumber(row[columns.seats]?.text ?? "");
      if (districtName.length === 0 || !slug || seats === null) {
        return unreadable(
          "unreadable_row",
          where,
          "選挙区の名前・目次のアンカー・定数のどれかを読めない"
        );
      }
      district = { slug, name: districtName, seats, members: [] };
      districts.push(district);
    }

    const kanaCell = row[columns.kana];
    if (!kanaCell || kanaCell.text.length === 0) {
      return unreadable("unreadable_row", where, "ふりがなを読めない");
    }
    // 所属党派のセルは、氏名のセルが縦につながった次の行にあることがある。
    const factionShortName =
      grid
        .filter((other) => other[columns.name] === nameCell)
        .map((other) => other[columns.faction]?.text ?? "")
        .find((text) => text.length > 0) ?? null;
    const name = splitPersonName(nameCell.text);
    const kana = splitPersonName(kanaCell.text);
    district.members.push({
      familyName: name.family,
      givenName: name.given,
      familyNameKana: kana.family,
      givenNameKana: kana.given,
      factionShortName,
      profileUrl: sameHostLink(nameCell, pageUrl),
    });
  }
  if (districts.length === 0) {
    return unreadable(
      "unreadable_row",
      "選挙区別議員名簿の表",
      "表に議員の行がない"
    );
  }

  const factionShortNames: DistrictRosterPage["factionShortNames"] = [];
  let term: DistrictRosterPage["term"] = null;
  for (const item of items) {
    if (item.type !== "text") {
      continue;
    }
    const shortName = SHORT_NAME.exec(item.text);
    if (shortName) {
      factionShortNames.push({ shortName: shortName[1], name: shortName[2] });
    }
    const termMatch = TERM.exec(item.text);
    if (termMatch && !term) {
      const startOn = parseJapaneseDate(termMatch[1]);
      const endOn = parseJapaneseDate(termMatch[2]);
      term = startOn && endOn ? { startOn, endOn } : null;
    }
  }

  return parsed({
    updatedOn: findUpdatedOn(items),
    term,
    factionShortNames,
    districts,
  });
}
