import { parseAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { parseJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { BillResult } from "#src/features/bills/shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import { parseBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import type { ParsedBill, SessionTerm } from "../types/assembly-site-pages.ts";
import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";
import { type OutlineCell, parseHtmlOutline } from "./html-outline.ts";

/** 「令和8年9月定例会提出分」の見出し。継続審査の議案が、出された会期の見出しの下に載る。 */
const SECTION_HEADING = /((?:令和|平成)\S+?年\S+?月(?:定例会|臨時会))提出分/;
/** 「議員提出議案一覧（令和8年11月定例会）」のような、ページの会期の見出し。 */
const PAGE_HEADING_TERM = /（((?:令和|平成)\S+?(?:定例会|臨時会))）/;
/**
 * 知事提出議案の表の上の一文。上程日と、議決していれば議決日と結果が入る。
 * 例: 知事提出議案（令和8年9月24日上程・令和8年10月14日可決）
 * 表の一部の議案だけを議決したときは、結果の後ろに番号が並ぶ。
 * 例: 知事提出議案（令和8年6月18日上程・令和8年7月3日承認（報第1号、報第2号、報第３号））
 */
const CAPTION =
  /（((?:令和|平成)[^（）・]+?日)上程(?:・((?:令和|平成)[^（）・]+?日)([^（）・]+?)(?:（([^（）]+)）)?)?）$/;

const RESULT_BY_LABEL = new Map<string, BillResult>(
  (Object.entries(BILL_RESULT_LABELS) as [BillResult, string][]).map(
    ([result, label]) => [label, result]
  )
);

type Caption = {
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
  /** 議決が表の一部の議案だけのとき、その議案（「報:1」の形）。全部なら null。 */
  decidedNumbers: Set<string> | null;
};

function numberKey(number: { series: string; number: number }): string {
  return `${number.series}:${number.number}`;
}

type Columns = {
  number: number;
  title: number;
  introducedOn: number | null;
  decidedOn: number | null;
  result: number | null;
  committee: number | null;
};

function compact(text: string): string {
  return text.replace(/\s/g, "");
}

/** 見出しの行から、列の位置を決める。「番号」と「件名」がなければ、議案の表ではない。 */
function findColumns(row: OutlineCell[]): Columns | null {
  const find = (...words: string[]) => {
    const index = row.findIndex((cell) =>
      words.some((word) => compact(cell.text).includes(word))
    );
    return index === -1 ? null : index;
  };
  const number = find("番号");
  const title = find("件名");
  if (number === null || title === null) {
    return null;
  }
  return {
    number,
    title,
    introducedOn: find("上程"),
    decidedOn: find("議決年月日", "議決日"),
    result: find("議決結果", "結果"),
    committee: find("提出委員会"),
  };
}

function parseResultLabel(text: string): BillResult | null | undefined {
  const label = compact(text);
  if (label.length === 0) {
    return null;
  }
  return RESULT_BY_LABEL.get(label);
}

function parseCaption(text: string): ParseResult<Caption> | null {
  const match = CAPTION.exec(compact(text));
  if (!match) {
    return null;
  }
  const introducedOn = parseJapaneseDate(match[1]);
  const decidedOn = match[2] ? parseJapaneseDate(match[2]) : null;
  const result = match[3] ? parseResultLabel(match[3]) : null;
  if (!introducedOn || (match[2] && !decidedOn)) {
    return unreadable("unreadable_row", text, "上程日か議決日を読めない");
  }
  if (result === undefined) {
    return unreadable("unknown_result", text, "知らない議決結果の語がある");
  }
  let decidedNumbers: Set<string> | null = null;
  if (match[4]) {
    const numbers = match[4].split(/[、，,]/).map(parseBillNumber);
    if (numbers.some((number) => number === null)) {
      return unreadable("unreadable_row", text, "議決した議案の番号を読めない");
    }
    decidedNumbers = new Set(
      numbers.flatMap((number) => (number ? [numberKey(number)] : []))
    );
  }
  return parsed({ introducedOn, decidedOn, result, decidedNumbers });
}

function cellText(row: OutlineCell[], index: number | null): string {
  return index === null ? "" : (row[index]?.text ?? "");
}

function parseRow(
  row: OutlineCell[],
  columns: Columns,
  caption: Caption | null,
  term: SessionTerm | null
): ParseResult<ParsedBill> {
  const rowText = row
    .map((cell) => cell.text)
    .filter((text) => text.length > 0)
    .join(" ");
  const number = parseBillNumber(cellText(row, columns.number));
  const title = cellText(row, columns.title);
  if (!number || title.length === 0) {
    return unreadable("unreadable_row", rowText, "議案の番号か件名を読めない");
  }

  const dateCell = (index: number | null): string | null | undefined => {
    const text = cellText(row, index);
    if (compact(text).length === 0) {
      return null;
    }
    return parseJapaneseDate(text) ?? undefined;
  };
  const introducedOn = dateCell(columns.introducedOn);
  const decidedOn = dateCell(columns.decidedOn);
  const result = parseResultLabel(cellText(row, columns.result));
  if (introducedOn === undefined || decidedOn === undefined) {
    return unreadable("unreadable_row", rowText, "日付を読めない");
  }
  if (result === undefined) {
    return unreadable("unknown_result", rowText, "知らない議決結果の語がある");
  }

  // 表の列にあればそれを、なければ表の上の一文を使う。
  const captionApplies =
    caption !== null &&
    (caption.decidedNumbers === null ||
      caption.decidedNumbers.has(numberKey(number)));
  const decision =
    decidedOn !== null || result !== null
      ? { decidedOn, result }
      : {
          decidedOn: captionApplies ? caption.decidedOn : null,
          result: captionApplies ? caption.result : null,
        };
  if ((decision.decidedOn === null) !== (decision.result === null)) {
    return unreadable(
      "unreadable_row",
      rowText,
      "議決日と議決結果の片方しかない"
    );
  }
  const committee = cellText(row, columns.committee);
  return parsed({
    term,
    numberSeries: number.series,
    number: number.number,
    title,
    submittingCommittee: committee.length > 0 ? committee : null,
    introducedOn: introducedOn ?? caption?.introducedOn ?? null,
    decidedOn: decision.decidedOn,
    result: decision.result,
  });
}

/**
 * 議案の一覧のページ（知事提出・議員提出・委員会提出）から、議案を読む。
 * - 列は見出しの行の文字（番号・件名・議決年月日・議決結果・提出委員会）で見分ける
 * - 知事提出議案は、上程日・議決日・結果が表の上の一文に書かれている
 * - 「令和8年9月定例会提出分」の見出しの下の議案は、その会期の議案とする
 * 議案の表が1つもなければ、ページの形が変わったとみなす。
 * 表はあるが行がなければ、0件として返す。
 */
export function parseBillListPage(html: string): ParseResult<ParsedBill[]> {
  const bills: ParsedBill[] = [];
  let tablesFound = 0;
  let sectionTerm: SessionTerm | null = null;
  let pageTerm: SessionTerm | null = null;
  let caption: Caption | null = null;

  for (const item of parseHtmlOutline(html)) {
    if (item.type === "heading") {
      const section = SECTION_HEADING.exec(compact(item.text));
      if (section) {
        sectionTerm = parseAssemblySessionName(section[1]);
        if (!sectionTerm) {
          return unreadable(
            "heading_not_found",
            item.text,
            "会期の名前を読めない"
          );
        }
      } else if (pageTerm === null) {
        const pageHeading = PAGE_HEADING_TERM.exec(compact(item.text));
        pageTerm = pageHeading
          ? parseAssemblySessionName(pageHeading[1])
          : null;
      }
      caption = null;
      continue;
    }
    if (item.type === "text") {
      const read = parseCaption(item.text);
      if (read && !read.ok) {
        return read;
      }
      if (read) {
        caption = read.value;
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
    for (const row of item.rows.slice(headerIndex + 1)) {
      if (row.every((cell) => compact(cell.text).length === 0)) {
        continue;
      }
      const bill = parseRow(row, columns, caption, sectionTerm ?? pageTerm);
      if (!bill.ok) {
        return bill;
      }
      bills.push(bill.value);
    }
    caption = null;
  }

  if (tablesFound === 0) {
    return unreadable(
      "table_not_found",
      "議案の一覧",
      "「番号」と「件名」の列のある表がない"
    );
  }
  return parsed(bills);
}
