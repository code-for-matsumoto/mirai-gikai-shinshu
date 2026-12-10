import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { parseJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { PetitionResult } from "#src/features/petitions/shared/types/petition-values.ts";
import { PETITION_RESULT_LABELS } from "#src/features/petitions/shared/utils/petition-labels.ts";
import { parsePetitionNumber } from "#src/features/petitions/shared/utils/petition-number.ts";
import type {
  ParsedPetition,
  SessionTerm,
} from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { type OutlineCell, parseHtmlOutline } from "./html-outline.ts";

/*
 * 請願・陳情の一覧のページ（「請願・陳情（令和8年6月定例会）」）を読む。
 *
 * 個人情報について（AGENTS.md の「扱う情報」）:
 * - このページには、県が措置を報告した請願の「請願者」（氏名・住所・団体名）が載る。
 *   表の列も、見出しの下の文も、決まった見出しの列（受理番号・件名・審査結果）と、
 *   決まった形の一文（受け付けた期間・付託分）のほかは読まない。読んでから捨てるのではなく、
 *   はじめから選ばない
 * - 「地方自治法第125条の規定による措置」の節（請願者が載る）は、次の大見出し（h2）まで読み飛ばす
 * - 読めなかったときの「どこで」（where）には、ページの文字を入れない。表の順番・行の番号・
 *   列の見出しだけにする（取得記録の error_message に残るため）
 */

/** 表の上の一文。「…までに受け付けた陳情・令和8年7月3日決定」。 */
const RECEIVED_CAPTION = /受け付けた(?:請願|陳情)/;
/** 表の上の一文。「令和5年6月定例会付託分・令和8年7月3日決定」。 */
const REFERRED_LABEL = /^((?:令和|平成)\S+?年\S+?月(?:定例会|臨時会))付託分/;
/** 一文の終わりの、結果が決まった日（取下げは「許可」）。 */
const DECISION_DATE = /・((?:令和|平成)[^・（）]+?日)(?:決定|許可)$/;
/** 「…受け付けた請願はありません。」 */
const NONE_RECEIVED = /受け付けた(?:請願|陳情)はありません/;
/** 請願者が載る節の見出し。 */
const SKIPPED_SECTION = /地方自治法|措置|処理経過/;
/** ページの大見出し「請願・陳情（令和8年6月定例会）」。 */
const PAGE_HEADING = /^請願・陳情（((?:令和|平成)\S+?(?:定例会|臨時会))）$/;

const RESULT_BY_LABEL = new Map<string, PetitionResult>([
  ...(Object.entries(PETITION_RESULT_LABELS) as [PetitionResult, string][]).map(
    ([result, label]): [string, PetitionResult] => [label, result]
  ),
  // 表記のゆれ。
  ["取り下げ", "withdrawn"],
  ["審査未了", "unfinished"],
]);

function compact(text: string): string {
  return text.replace(/[\s 　]/g, "");
}

/** 表の上の一文から読む、その表の請願・陳情の会期と、結果が決まった日。 */
type TableGroup = {
  /** 付託された会期。ページの会期なら null。 */
  term: SessionTerm | null;
  decidedOn: string | null;
};

type Columns = { number: number; title: number; result: number | null };

/**
 * 見出しの行から、読む列の位置を決める。「受理番号」と「件名」の列がなければ、
 * 請願・陳情の表ではない。ほかの列（措置の有無など）は位置も持たない。
 */
function findColumns(row: OutlineCell[]): Columns | null {
  const find = (word: string) => {
    const index = row.findIndex(
      (cell) => cell.header && compact(cell.text) === word
    );
    return index === -1 ? null : index;
  };
  const number = find("受理番号");
  const title = find("件名");
  if (number === null || title === null) {
    return null;
  }
  return { number, title, result: find("審査結果") };
}

/** 表の上の一文を読む。決まった形でなければ null（ほかの文として読み飛ばす）。 */
function parseGroupText(text: string): ParseResult<TableGroup> | null {
  const sentence = compact(text);
  const referred = REFERRED_LABEL.exec(sentence);
  if (!referred && !RECEIVED_CAPTION.test(sentence)) {
    return null;
  }
  if (NONE_RECEIVED.test(sentence)) {
    return null;
  }
  const term = referred ? parseAssemblySessionName(referred[1]) : null;
  if (referred && !term) {
    return unreadable(
      "heading_not_found",
      "表の上の「付託分」の一文",
      "付託された会期の名前を読めない"
    );
  }
  const decision = DECISION_DATE.exec(sentence);
  const decidedOn = decision ? parseJapaneseDate(decision[1]) : null;
  if (decision && !decidedOn) {
    return unreadable(
      "unreadable_row",
      "表の上の一文の日付",
      "結果が決まった日を読めない"
    );
  }
  return parsed({ term, decidedOn });
}

function cellText(row: OutlineCell[], index: number | null): string {
  return index === null ? "" : (row[index]?.text ?? "");
}

export type PetitionListPage = {
  /** ページの大見出しの会期。 */
  term: SessionTerm;
  petitions: ParsedPetition[];
};

/**
 * 請願・陳情の一覧のページから、受理番号・件名・審査の結果を読む。
 * - 区分（請願・陳情）は、受理番号の頭の字（請・陳）で決める
 * - 結果が決まった日は、表の上の一文の「・令和8年7月3日決定」から読む
 * - 「令和5年6月定例会付託分」の一文の下の表は、その会期に付託されたものとする
 * - 審査結果の欄が空なら、審査中（null）
 * 請願・陳情の表が1つもなく、「受け付けた…はありません」の一文もなければ、
 * ページの形が変わったとみなす。
 */
export function parsePetitionListPage(
  html: string
): ParseResult<PetitionListPage> {
  const petitions: ParsedPetition[] = [];
  let pageTerm: SessionTerm | null = null;
  let headingSeen = false;
  let skipping = false;
  let group: TableGroup | null = null;
  let tablesFound = 0;
  let noneReceived = false;

  for (const item of parseHtmlOutline(html)) {
    if (item.type === "heading") {
      const heading = compact(item.text);
      if (item.level === 1 && !headingSeen) {
        headingSeen = true;
        const match = PAGE_HEADING.exec(heading);
        pageTerm = match ? parseAssemblySessionName(match[1]) : null;
        if (!pageTerm) {
          return unreadable(
            "heading_not_found",
            "大見出し",
            "大見出しが「請願・陳情（令和8年11月定例会）」の形でない"
          );
        }
      } else if (item.level <= 2) {
        skipping = false;
      } else if (SKIPPED_SECTION.test(heading)) {
        skipping = true;
      }
      group = null;
      continue;
    }
    if (skipping || !headingSeen) {
      continue;
    }
    if (item.type === "text") {
      if (NONE_RECEIVED.test(compact(item.text))) {
        noneReceived = true;
        continue;
      }
      const read = parseGroupText(item.text);
      if (read && !read.ok) {
        return read;
      }
      if (read) {
        group = read.value;
      }
      continue;
    }
    if (item.type !== "table") {
      continue;
    }

    const headerIndex = item.rows.findIndex((row) => findColumns(row) !== null);
    const columns =
      headerIndex === -1 ? null : findColumns(item.rows[headerIndex]);
    if (!columns) {
      continue;
    }
    tablesFound += 1;
    const tableLabel = `${tablesFound}つ目の表`;
    const rows = item.rows.slice(headerIndex + 1);
    for (const [index, row] of rows.entries()) {
      if (row.every((cell) => compact(cell.text).length === 0)) {
        continue;
      }
      const where = `${tableLabel}の${index + 1}行目`;
      const number = parsePetitionNumber(cellText(row, columns.number));
      const title = cellText(row, columns.title);
      if (!number || compact(title).length === 0) {
        return unreadable(
          "unreadable_row",
          `${where}（受理番号・件名の列）`,
          "受理番号か件名を読めない"
        );
      }
      const label = compact(cellText(row, columns.result));
      const result = label.length === 0 ? null : RESULT_BY_LABEL.get(label);
      if (result === undefined) {
        return unreadable(
          "unknown_result",
          `${where}（審査結果の列）`,
          "知らない審査結果の語がある"
        );
      }
      petitions.push({
        term: group?.term ?? null,
        kind: number.kind,
        number: number.number,
        title,
        result,
        decidedOn: result === null ? null : (group?.decidedOn ?? null),
      });
    }
  }

  if (!pageTerm) {
    return unreadable(
      "heading_not_found",
      "大見出しなし",
      "請願・陳情のページの大見出しがない"
    );
  }
  if (tablesFound === 0 && !noneReceived) {
    return unreadable(
      "table_not_found",
      "請願・陳情の一覧",
      "「受理番号」と「件名」の列のある表がない"
    );
  }
  return parsed({ term: pageTerm, petitions });
}
