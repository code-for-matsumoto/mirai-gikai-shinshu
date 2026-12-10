import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { SessionTerm } from "../types/assembly-site-pages.ts";
import type {
  FetchedPageKind,
  FetchOutcome,
} from "../types/fetch-record-values.ts";
import type {
  ImportRunStatus,
  ImportRunTarget,
  ImportRunTrigger,
} from "../types/import-run-values.ts";

/** 取得したページの種類の表示名。 */
export const FETCHED_PAGE_KIND_LABELS: Record<FetchedPageKind, string> = {
  session_list: "定例会等の一覧",
  session: "会期のページ",
  schedule: "会期日程",
  bill_list: "議案の一覧",
  petition_list: "請願・陳情の一覧",
  question_notice: "発言通告",
  roster_index: "議員の紹介",
  faction_roster: "党派別議員名簿",
  district_roster: "選挙区別議員名簿",
  committee_roster: "委員会別議員名簿",
};

/** 取得の結果の表示名。 */
export const FETCH_OUTCOME_LABELS: Record<FetchOutcome, string> = {
  succeeded: "成功",
  unreadable: "読めなかった",
  fetch_failed: "通信の失敗",
  import_failed: "反映の失敗",
};

/** 実行の状態の表示名。 */
export const IMPORT_RUN_STATUS_LABELS: Record<ImportRunStatus, string> = {
  running: "実行中",
  succeeded: "完了",
  failed: "失敗",
};

/** 何が起動したかの表示名。 */
export const IMPORT_RUN_TRIGGER_LABELS: Record<ImportRunTrigger, string> = {
  cron: "定期実行",
  admin: "手で起動",
};

/** 何を読んだかの表示名。 */
export const IMPORT_RUN_TARGET_LABELS: Record<ImportRunTarget, string> = {
  bills: "会期と議案",
  roster: "会派・議員・委員会の名簿",
};

/** 名簿の版をどうしたかの表示名（roster-import.ts の saveRosterImport の結果）。 */
const ROSTER_ACTION_LABELS: Record<string, string> = {
  create: "名簿の下書きを作成",
  unchanged: "名簿は公開中のものと同じ",
  draft_unchanged: "名簿は判断待ちの下書きと同じ",
  discarded_before: "名簿は「公開しない」とした版と同じ",
};

/** 発言通告の版をどうしたかの表示名（save-question-notice-import.ts の結果）。 */
const QUESTION_NOTICE_ACTION_LABELS: Record<string, string> = {
  created: "下書きを作成",
  draft_unchanged: "判断待ちの下書きと同じ",
  unchanged: "公開中のものと同じ",
  discarded_before: "「公開しない」とした版と同じ",
};

/**
 * 実行で読んだものの説明（「令和8年11月定例会・令和8年9月定例会」）。
 * 会期の指定がなければ開会中の会期。名簿の取り込みなら「会派・議員・委員会の名簿」。
 */
export function describeImportTerms(
  terms: SessionTerm[] | null,
  target: ImportRunTarget = "bills"
): string {
  if (target === "roster") {
    return IMPORT_RUN_TARGET_LABELS.roster;
  }
  if (!terms || terms.length === 0) {
    return "開会中と閉会直後の会期";
  }
  return terms.map(formatAssemblySessionName).join("・");
}

/** 実行の結果（Workflow が記録した件数）の説明。 */
export function describeImportRunResult(
  result: Record<string, unknown> | null
): string | null {
  if (!result) {
    return null;
  }
  const parts: string[] = [];
  if (typeof result.pages === "number") {
    parts.push(`${result.pages}ページを取得`);
  }
  if (typeof result.petitionPages === "number" && result.petitionPages > 0) {
    parts.push(`請願・陳情の一覧${result.petitionPages}ページを取得`);
  }
  if (
    typeof result.questionNoticePages === "number" &&
    result.questionNoticePages > 0
  ) {
    parts.push(`発言通告${result.questionNoticePages}ページを取得`);
  }
  if (typeof result.sessions === "number") {
    parts.push(`会期${result.sessions}件`);
  }
  if (typeof result.skipped === "number" && result.skipped > 0) {
    parts.push(`上限を超えて読まなかったページ${result.skipped}件`);
  }
  if ("roster" in result) {
    parts.push(
      typeof result.roster === "string"
        ? (ROSTER_ACTION_LABELS[result.roster] ?? result.roster)
        : "名簿を読めなかったため、版を作らなかった"
    );
    if (typeof result.warnings === "number" && result.warnings > 0) {
      parts.push(`確かめてほしいこと${result.warnings}件`);
    }
  }
  return parts.length > 0 ? parts.join("・") : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/**
 * 取得記録の summary（読んだ結果の件数など）を、画面に出す文にする。
 * 形は assembly-site-import.ts の各ページの読み取りが決める。読めない項目は飛ばす。
 */
export function describeFetchSummary(
  pageKind: FetchedPageKind,
  summary: Record<string, unknown> | null
): string | null {
  if (!summary) {
    return null;
  }
  const parts: string[] = [];
  switch (pageKind) {
    case "session_list": {
      const listed = numberOf(summary.listed);
      if (listed !== null) parts.push(`一覧の会期${listed}件`);
      const targets = stringsOf(summary.targets);
      parts.push(
        targets.length > 0 ? `読む会期: ${targets.join("、")}` : "読む会期なし"
      );
      break;
    }
    case "session": {
      if (typeof summary.session === "string") {
        parts.push(
          summary.created === true
            ? `${summary.session}（新しく作成）`
            : summary.session
        );
      }
      const pages = numberOf(summary.billListPages);
      if (pages !== null) parts.push(`議案の一覧${pages}ページ`);
      break;
    }
    case "schedule": {
      const updated = stringsOf(summary.updated);
      parts.push(
        updated.length > 0 ? "開会日・閉会日を更新" : "日程は変わらず"
      );
      break;
    }
    case "bill_list": {
      const bills = numberOf(summary.bills);
      if (bills !== null) parts.push(`議案${bills}件`);
      const counts: [string, unknown][] = [
        ["新規", summary.created],
        ["更新", summary.updated],
        ["候補の追加", summary.candidatesCreated],
        ["候補の更新", summary.candidatesUpdated],
        ["候補の削除", summary.candidatesDeleted],
      ];
      for (const [label, value] of counts) {
        const count = numberOf(value);
        if (count) parts.push(`${label}${count}件`);
      }
      const missing = stringsOf(summary.missing);
      if (missing.length > 0) {
        parts.push(`ページから消えた議案: ${missing.join("、")}`);
      }
      const skipped = stringsOf(summary.skippedSessions);
      if (skipped.length > 0) {
        parts.push(`取り込んでいない会期の議案: ${skipped.join("、")}`);
      }
      break;
    }
    case "petition_list": {
      const petitions = numberOf(summary.petitions);
      if (petitions !== null) parts.push(`請願・陳情${petitions}件`);
      const counts: [string, unknown][] = [
        ["新規", summary.created],
        ["更新", summary.updated],
        ["候補の追加", summary.candidatesCreated],
        ["候補の更新", summary.candidatesUpdated],
        ["候補の削除", summary.candidatesDeleted],
      ];
      for (const [label, value] of counts) {
        const count = numberOf(value);
        if (count) parts.push(`${label}${count}件`);
      }
      const missing = stringsOf(summary.missing);
      if (missing.length > 0) {
        parts.push(`ページから消えた請願・陳情: ${missing.join("、")}`);
      }
      const skipped = stringsOf(summary.skippedSessions);
      if (skipped.length > 0) {
        parts.push(`取り込んでいない会期の請願・陳情: ${skipped.join("、")}`);
      }
      break;
    }
    case "question_notice": {
      const speakers = numberOf(summary.speakers);
      if (speakers !== null) parts.push(`発言者${speakers}人`);
      const topics = numberOf(summary.topics);
      if (topics !== null) parts.push(`質問の項目${topics}件`);
      if (typeof summary.action === "string") {
        parts.push(
          QUESTION_NOTICE_ACTION_LABELS[summary.action] ?? summary.action
        );
      }
      const pending = numberOf(summary.pendingSpeakers);
      if (pending) parts.push(`名簿とつながらない発言者${pending}人`);
      break;
    }
    case "roster_index":
      break;
    case "faction_roster": {
      if (typeof summary.asOf === "string")
        parts.push(`${formatJapaneseDate(summary.asOf)}現在`);
      const factions = numberOf(summary.factions);
      if (factions !== null) parts.push(`会派${factions}（無所属を含む）`);
      const members = numberOf(summary.members);
      if (members !== null) parts.push(`議員${members}人`);
      break;
    }
    case "district_roster": {
      const districts = numberOf(summary.districts);
      if (districts !== null) parts.push(`選挙区${districts}`);
      const members = numberOf(summary.members);
      if (members !== null) parts.push(`議員${members}人`);
      break;
    }
    case "committee_roster": {
      const committees = numberOf(summary.committees);
      if (committees !== null) parts.push(`委員会${committees}`);
      break;
    }
  }
  return parts.length > 0 ? parts.join("・") : null;
}
