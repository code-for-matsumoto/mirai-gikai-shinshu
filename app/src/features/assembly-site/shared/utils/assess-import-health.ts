/**
 * 取り込みの状態から、運営者が気づくべきこと（失敗・止まった実行・続けて読めないページ）を
 * 決める。管理画面のトップに出す。DB と Workflow には触らない。現在の時刻は引数で受け取る。
 */
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { FetchOutcome } from "../types/fetch-record-values.ts";
import type { ImportRunStatus } from "../types/import-run-values.ts";
import { FETCH_OUTCOME_LABELS } from "./import-labels.ts";
import { isStalledImportRun, toDbTimestamp } from "./import-run-state.ts";

/**
 * 完了した取り込みがない時間が、これを超えたら知らせる。定期実行は日本時間の
 * 7時と17時（間は最長14時間）なので、2回続けて完了しなかったときに届く長さにする。
 */
export const IMPORT_SUCCESS_MAX_AGE_HOURS = 26;

/** 取得記録を振り返る日数。これより前の失敗は、知らせない。 */
export const FETCH_PROBLEM_LOOKBACK_DAYS = 7;

/** 同じページが、新しい方からこの回数続けて失敗したら「続けて失敗」とする。 */
export const REPEATED_FAILURE_COUNT = 2;

export type ImportHealthIssueKind =
  | "never_imported"
  | "latest_run_failed"
  | "latest_roster_run_failed"
  | "no_recent_success"
  | "stalled_run"
  | "repeated_fetch_failures"
  | "latest_fetch_failed";

export type ImportHealthIssue = {
  kind: ImportHealthIssueKind;
  /** danger: すぐ見る。warning: 様子を見て、続くなら対応する。 */
  level: "danger" | "warning";
  title: string;
  detail: string;
  /** 詳しく見る画面。 */
  href: "/admin/imports" | "/admin/imports?problems=1";
};

export type ImportHealthInput = {
  /** 会期と議案の取り込みの、いちばん新しい実行の記録。 */
  latestRun: { status: ImportRunStatus; startedAt: string } | null;
  /** 会期と議案の取り込みの、最後に完了した実行の記録。 */
  latestSucceededRun: { startedAt: string; finishedAt: string | null } | null;
  /** 名簿の取り込みの、いちばん新しい実行の記録（まだなければ null）。 */
  latestRosterRun?: { status: ImportRunStatus; startedAt: string } | null;
  /** 「実行中」のままの記録（Workflow に確かめ直したあと）。 */
  unfinishedRuns: { startedAt: string }[];
  /** 振り返る期間（fetchProblemsSince 以降）の取得記録。新しい順。 */
  recentFetchRecords: {
    url: string;
    outcome: FetchOutcome;
    fetchedAt: string;
  }[];
  now: Date;
};

export type ImportHealth = {
  /** 気づくべきこと。danger が先。空なら問題なし。 */
  issues: ImportHealthIssue[];
  /** 最後に完了した取り込みの終わった時刻（なければ null）。 */
  lastSucceededAt: string | null;
  /** 振り返った取得記録の件数と、その期間の日数（「問題なし」のときに出す）。 */
  checkedFetches: number;
  lookbackDays: number;
};

/** 取得記録を、この時刻以降について読む（FETCH_PROBLEM_LOOKBACK_DAYS 日前）。 */
export function fetchProblemsSince(now: Date): string {
  return toDbTimestamp(
    new Date(now.getTime() - FETCH_PROBLEM_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
  );
}

function hoursBetween(fromIsoUtc: string, to: Date): number {
  return (to.getTime() - Date.parse(fromIsoUtc)) / (60 * 60 * 1000);
}

/** 失敗した URL の数を、結果ごとに数えて「読めなかった 2ページ・通信の失敗 1ページ」にする。 */
function describeOutcomes(outcomes: FetchOutcome[]): string {
  const counts = new Map<FetchOutcome, number>();
  for (const outcome of outcomes) {
    counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
  }
  return [...counts]
    .map(
      ([outcome, count]) => `${FETCH_OUTCOME_LABELS[outcome]} ${count}ページ`
    )
    .join("・");
}

/**
 * URL ごとに、新しい方から続けて失敗した回数を数える。
 * 最新の記録が成功の URL は 0 回。返すのは、1回以上失敗している URL だけ。
 */
export function countLeadingFailures(
  records: ImportHealthInput["recentFetchRecords"]
): { url: string; failures: number; latestOutcome: FetchOutcome }[] {
  const byUrl = new Map<
    string,
    { failures: number; latestOutcome: FetchOutcome; done: boolean }
  >();
  for (const record of records) {
    const current = byUrl.get(record.url);
    const failed = record.outcome !== "succeeded";
    if (!current) {
      byUrl.set(record.url, {
        failures: failed ? 1 : 0,
        latestOutcome: record.outcome,
        done: !failed,
      });
      continue;
    }
    if (current.done) {
      continue;
    }
    if (failed) {
      current.failures += 1;
    } else {
      current.done = true;
    }
  }
  return [...byUrl]
    .filter(([, value]) => value.failures > 0)
    .map(([url, value]) => ({
      url,
      failures: value.failures,
      latestOutcome: value.latestOutcome,
    }));
}

export function assessImportHealth(input: ImportHealthInput): ImportHealth {
  const { now } = input;
  const issues: ImportHealthIssue[] = [];
  const lastSucceededAt =
    input.latestSucceededRun?.finishedAt ??
    input.latestSucceededRun?.startedAt ??
    null;

  if (input.latestRun === null) {
    issues.push({
      kind: "never_imported",
      level: "warning",
      title: "まだ取り込みの記録がありません",
      detail:
        "定期実行は毎日7時と17時です。急ぐときは「取り込み」の画面から起動します。",
      href: "/admin/imports",
    });
  } else {
    if (input.latestRun.status === "failed") {
      issues.push({
        kind: "latest_run_failed",
        level: "danger",
        title: "最後の取り込みが失敗しました",
        detail: `${formatJapanDateTime(input.latestRun.startedAt, now)} に始まった取り込みが、途中で止まりました。失敗の理由は「取り込み」の画面にあります。もう一度起動して、続けて失敗するときは開発の担当に知らせてください。`,
        href: "/admin/imports",
      });
    }
    if (
      lastSucceededAt === null ||
      hoursBetween(lastSucceededAt, now) > IMPORT_SUCCESS_MAX_AGE_HOURS
    ) {
      issues.push({
        kind: "no_recent_success",
        level: "danger",
        title: `${IMPORT_SUCCESS_MAX_AGE_HOURS}時間より長く、取り込みが完了していません`,
        detail: lastSucceededAt
          ? `最後に完了したのは ${formatJapanDateTime(lastSucceededAt, now)} です。定期実行（毎日7時と17時）が動いていないか、続けて失敗しています。`
          : "完了した取り込みの記録がありません。定期実行（毎日7時と17時）が動いていないか、続けて失敗しています。",
        href: "/admin/imports",
      });
    }
  }

  if (input.latestRosterRun?.status === "failed") {
    issues.push({
      kind: "latest_roster_run_failed",
      level: "warning",
      title: "最後の名簿の取り込みが失敗しました",
      detail: `${formatJapanDateTime(input.latestRosterRun.startedAt, now)} に始まった名簿の取り込みが、途中で止まりました。公開している名簿は変わりません。失敗の理由は「取り込み」の画面にあります。続けて失敗するときは開発の担当に知らせてください。`,
      href: "/admin/imports",
    });
  }

  const stalled = input.unfinishedRuns.filter((run) =>
    isStalledImportRun({ status: "running", startedAt: run.startedAt }, now)
  );
  if (stalled.length > 0) {
    issues.push({
      kind: "stalled_run",
      level: "warning",
      title: "実行中のまま止まっているかもしれない取り込みがあります",
      detail: `${stalled.length}件が、始まってから30分より長くたっても終わっていません。次の取り込みは起動できます。数時間たっても変わらないときは、開発の担当に知らせてください。`,
      href: "/admin/imports",
    });
  }

  const failing = countLeadingFailures(input.recentFetchRecords);
  const repeated = failing.filter(
    (item) => item.failures >= REPEATED_FAILURE_COUNT
  );
  const once = failing.filter((item) => item.failures < REPEATED_FAILURE_COUNT);
  if (repeated.length > 0) {
    issues.push({
      kind: "repeated_fetch_failures",
      level: "danger",
      title: "続けて読めないページがあります",
      detail: `${describeOutcomes(repeated.map((item) => item.latestOutcome))}。「読めなかった」は、県議会サイトのページの形が変わった可能性があります。開発の担当に知らせてください。`,
      href: "/admin/imports?problems=1",
    });
  }
  if (once.length > 0) {
    issues.push({
      kind: "latest_fetch_failed",
      level: "warning",
      title: "最後の取得で読めなかったページがあります",
      detail: `${describeOutcomes(once.map((item) => item.latestOutcome))}。一時的なこともあります。次の取り込みでも読めなければ、「続けて読めないページ」として出ます。`,
      href: "/admin/imports?problems=1",
    });
  }

  issues.sort((a, b) =>
    a.level === b.level ? 0 : a.level === "danger" ? -1 : 1
  );
  return {
    issues,
    lastSucceededAt,
    checkedFetches: input.recentFetchRecords.length,
    lookbackDays: FETCH_PROBLEM_LOOKBACK_DAYS,
  };
}
