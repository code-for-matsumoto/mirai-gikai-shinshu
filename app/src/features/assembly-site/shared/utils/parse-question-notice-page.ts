import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import {
  toHalfWidthDigits,
  toIsoDate,
} from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { QuestionNoticeEntry } from "#src/features/question-notices/shared/types/question-notice-content.ts";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { nameKey } from "#src/features/roster/shared/utils/member-slug.ts";
import type { SessionTerm } from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import {
  normalizeSpace,
  type OutlineCell,
  type OutlineItem,
  parseHtmlOutline,
} from "./html-outline.ts";

/*
 * 発言通告のページ（「発言通告（令和8年11月定例会）」）を読む。
 *
 * ページの形（2026年6月・9月・11月定例会で同じ）:
 * - 見出し「発言通告者（代表質問・質疑）」「発言通告者（一般質問・質疑）」の下に、
 *   日ごとの表（表の見出しに「12月1日（火曜日）」）。列は 発言順位・氏名（ふりがな）・
 *   所属党派・発言割当時間（分）
 * - 見出し「質問・質疑予定項目」の下に、発言者ごとの見出し「丸山　寿子（まるやま　としこ）（改革信）」と、
 *   質問の項目のリスト（`<ul><li>`）。並びは表の行と同じ
 *
 * 読むのは、日・種類・発言順位・氏名・ふりがな・所属党派（略称）・質問の項目の見出しの文字だけ。
 * 発言割当時間は読まない。項目のリストの外の文（説明など）も読まない。
 * 議員の氏名は公人の情報なので、読めなかったときの「どこで」（where）に入れてよい。
 */

/** ページの見出し「発言通告（令和8年11月定例会）」。 */
const PAGE_HEADING = /^発言通告（((?:令和|平成)\S+?(?:定例会|臨時会))）$/;
/** 表の上の見出し「発言通告者（一般質問・質疑）」。 */
const SPEAKERS_HEADING = /^発言通告者/;
/** 質問の項目の節の見出し。 */
const TOPICS_HEADING = /^質問・質疑予定項目$/;
/** 表の見出し（caption）の日付「12月1日（火曜日）」。 */
const TABLE_DATE = /(?:^|\s)([0-9]{1,2})月([0-9]{1,2})日(?:（.曜日?）)?$/;
/** 表の氏名の欄「丸山　寿子（まるやま　としこ）」。 */
const NAME_CELL = /^(.+?)（([^（）]+)）$/;
/** 項目の節の見出し「丸山　寿子（まるやま　としこ）（改革信）」。会派の欄はないこともある。 */
const SPEAKER_HEADING = /^(.+?)（([^（）]+)）(?:（([^（）]*)）)?$/;

/** 質問の項目の文字の長さの上限。これより長ければ、見出しではない文を読んでいる。 */
export const MAX_TOPIC_LENGTH = 300;

export type QuestionNoticePage = {
  /** ページの見出しの会期。 */
  term: SessionTerm;
  /** 表の順（種類ごと・日ごと・発言順位の順）。 */
  entries: QuestionNoticeEntry[];
};

type TableRow = Omit<QuestionNoticeEntry, "topics">;

type TopicSection = {
  speakerName: string;
  topics: string[];
};

function compact(text: string): string {
  return text.replace(/[\s 　]/g, "");
}

function kindOf(heading: string): QuestionKind | null {
  if (heading.includes("代表質問")) {
    return "representative";
  }
  if (heading.includes("一般質問")) {
    return "general";
  }
  return null;
}

type Columns = { order: number; name: number; faction: number | null };

/** 見出しの行から、読む列の位置を決める。発言順位と氏名の列がなければ、発言通告の表ではない。 */
function findColumns(row: OutlineCell[]): Columns | null {
  const find = (pattern: RegExp) => {
    const index = row.findIndex(
      (cell) => cell.header && pattern.test(compact(cell.text))
    );
    return index === -1 ? null : index;
  };
  const order = find(/^(?:発言)?順位$/);
  const name = find(/^氏名/);
  if (order === null || name === null) {
    return null;
  }
  return { order, name, faction: find(/^(?:所属)?(?:党派|会派)$/) };
}

/** 表の見出しの日付を `YYYY-MM-DD` にする。年は会期の年（会期の月より前の月なら翌年）。 */
function toSpeakingOn(text: string, term: SessionTerm): string | null {
  const match = TABLE_DATE.exec(toHalfWidthDigits(normalizeSpace(text)));
  if (!match) {
    return null;
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  return toIsoDate(term.year + (month < term.month ? 1 : 0), month, day);
}

/** 氏名の欄の文字を、氏名とふりがなに分ける。 */
function splitNameCell(
  text: string
): { speakerName: string; speakerKana: string } | null {
  const match = NAME_CELL.exec(normalizeSpace(text));
  if (!match) {
    return null;
  }
  const speakerName = normalizeSpace(match[1]);
  const speakerKana = normalizeSpace(match[2]);
  return speakerName && speakerKana ? { speakerName, speakerKana } : null;
}

/** 発言者の表を読む（日と種類は、表の前の見出しから）。 */
function readTable(
  rows: OutlineCell[][],
  context: { kind: QuestionKind; speakingOn: string; where: string }
): ParseResult<TableRow[]> {
  const headerIndex = rows.findIndex((row) => findColumns(row) !== null);
  if (headerIndex === -1) {
    return unreadable(
      "table_not_found",
      context.where,
      "発言順位と氏名の列が見つからない"
    );
  }
  const columns = findColumns(rows[headerIndex]) as Columns;
  const result: TableRow[] = [];
  for (const [index, row] of rows.slice(headerIndex + 1).entries()) {
    if (row.every((cell) => cell.text === "")) {
      continue;
    }
    const where = `${context.where}の${index + 1}行目`;
    const orderText = toHalfWidthDigits(row[columns.order]?.text ?? "");
    if (!/^[0-9]+$/.test(orderText) || Number(orderText) < 1) {
      return unreadable("unreadable_row", where, "発言順位を読めない");
    }
    const name = splitNameCell(row[columns.name]?.text ?? "");
    if (!name) {
      return unreadable(
        "unreadable_row",
        where,
        "氏名の欄が「氏名（ふりがな）」の形でない"
      );
    }
    const faction =
      columns.faction === null
        ? ""
        : normalizeSpace(row[columns.faction]?.text ?? "");
    result.push({
      kind: context.kind,
      speakingOn: context.speakingOn,
      speakingOrder: Number(orderText),
      ...name,
      factionLabel: faction === "" ? null : faction,
    });
  }
  return parsed(result);
}

/**
 * 「質問・質疑予定項目」の節を読む。発言者の見出しのすぐあとの、リストの項目だけを項目とする。
 * リストでない文が出たら、その発言者の項目は終わり
 * （ページの終わりの「このページのトップへ」やサイトの案内を、項目にしないため）。
 * 発言者の見出しの形でない見出しが出たら、節は終わり。
 */
function readTopicSections(items: OutlineItem[]): TopicSection[] {
  const sections: TopicSection[] = [];
  let current: TopicSection | null = null;
  let closed = false;
  for (const item of items) {
    if (item.type === "heading") {
      const match = SPEAKER_HEADING.exec(item.text);
      if (!match) {
        break;
      }
      current = { speakerName: normalizeSpace(match[1]), topics: [] };
      closed = false;
      sections.push(current);
      continue;
    }
    if (!current || closed || item.type !== "text") {
      continue;
    }
    if (item.listItem) {
      current.topics.push(item.text);
    } else {
      closed = true;
    }
  }
  return sections;
}

/**
 * 発言通告のページを読む。
 * 表の行と、質問の項目の節を、氏名で（並びの順に）組み合わせる。どちらかにしかない発言者がいれば、
 * ページの形が変わったとみなして読めなかったことにする（片方だけを黙って捨てないため）。
 */
export function parseQuestionNoticePage(
  html: string
): ParseResult<QuestionNoticePage> {
  const items = parseHtmlOutline(html);

  const headingText = items
    .filter((item) => item.type === "heading")
    .map((item) => compact(item.text))
    .find((text) => PAGE_HEADING.test(text));
  const termText = headingText ? PAGE_HEADING.exec(headingText)?.[1] : null;
  const term = termText ? parseAssemblySessionName(termText) : null;
  if (!term) {
    return unreadable(
      "heading_not_found",
      "見出し",
      "ページの見出しが「発言通告（令和8年11月定例会）」の形でない"
    );
  }

  const rows: TableRow[] = [];
  let kind: QuestionKind | null = null;
  let kindHeading = "";
  let speakingOn: string | null = null;
  let tableCount = 0;
  let topicsStart = -1;
  for (const [index, item] of items.entries()) {
    if (item.type === "heading") {
      if (TOPICS_HEADING.test(compact(item.text))) {
        topicsStart = index + 1;
        break;
      }
      if (SPEAKERS_HEADING.test(compact(item.text))) {
        kind = kindOf(item.text);
        kindHeading = item.text;
        if (!kind) {
          return unreadable(
            "heading_not_found",
            item.text,
            "発言通告者の見出しの種類（代表質問・一般質問）を読めない"
          );
        }
        speakingOn = null;
      }
      continue;
    }
    if (!kind) {
      continue;
    }
    if (item.type === "text") {
      speakingOn = toSpeakingOn(item.text, term) ?? speakingOn;
      continue;
    }
    if (item.type !== "table") {
      continue;
    }
    tableCount += 1;
    const where = `「${kindHeading}」の${tableCount}つ目の表`;
    if (!speakingOn) {
      return unreadable("unreadable_row", where, "表の日付を読めない");
    }
    const table = readTable(item.rows, { kind, speakingOn, where });
    if (!table.ok) {
      return table;
    }
    rows.push(...table.value);
    // 次の表の日付は、その表の見出しから読み直す。
    speakingOn = null;
  }

  if (rows.length === 0) {
    return unreadable(
      "table_not_found",
      "発言通告者",
      "発言通告者の表が見つからない"
    );
  }
  if (topicsStart === -1) {
    return unreadable(
      "heading_not_found",
      "質問・質疑予定項目",
      "質問の項目の見出しが見つからない"
    );
  }

  const seen = new Set<string>();
  for (const row of rows) {
    const key = `${row.kind}-${row.speakingOrder}`;
    if (seen.has(key)) {
      return unreadable(
        "unreadable_row",
        `${row.speakerName}（${row.speakingOrder}番）`,
        "同じ種類の質問に、同じ発言順位が2つある"
      );
    }
    seen.add(key);
  }

  const sections = readTopicSections(items.slice(topicsStart));
  if (sections.every((section) => section.topics.length === 0)) {
    return unreadable(
      "unreadable_row",
      "質問・質疑予定項目",
      "質問の項目のリストが見つからない"
    );
  }
  const used = new Set<number>();
  const entries: QuestionNoticeEntry[] = [];
  let cursor = 0;
  for (const row of rows) {
    const key = nameKey(row.speakerName);
    // ふつうは表と同じ並び。並びが違っても、まだ使っていない同じ氏名の節を探す
    // （同じ議員が代表質問と一般質問の両方に出るときは、前から順に使う）。
    const indexes = sections.map((_, index) => index);
    const order = [...indexes.slice(cursor), ...indexes.slice(0, cursor)];
    const found =
      order.find(
        (index) =>
          !used.has(index) && nameKey(sections[index].speakerName) === key
      ) ?? -1;
    if (found === -1) {
      return unreadable(
        "unreadable_row",
        row.speakerName,
        "表の発言者の、質問の項目が見つからない"
      );
    }
    used.add(found);
    cursor = found + 1;
    const topics = sections[found].topics;
    const tooLong = topics.find((topic) => topic.length > MAX_TOPIC_LENGTH);
    if (tooLong !== undefined) {
      return unreadable(
        "unreadable_row",
        row.speakerName,
        `質問の項目が${MAX_TOPIC_LENGTH}文字より長い`
      );
    }
    entries.push({ ...row, topics });
  }
  const unused = sections.find((_, index) => !used.has(index));
  if (unused) {
    return unreadable(
      "unreadable_row",
      unused.speakerName,
      "質問の項目の発言者が、表にいない"
    );
  }
  return parsed({ term, entries });
}
