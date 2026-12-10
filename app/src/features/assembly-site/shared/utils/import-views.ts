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
import {
  describeFetchSummary,
  describeImportRunResult,
  describeImportTerms,
  FETCH_OUTCOME_LABELS,
  FETCHED_PAGE_KIND_LABELS,
  IMPORT_RUN_STATUS_LABELS,
  IMPORT_RUN_TRIGGER_LABELS,
} from "./import-labels.ts";
import { isStalledImportRun } from "./import-run-state.ts";

/** 取り込みの実行の記録を、画面に出す形にする。 */
export type ImportRunView = {
  id: number;
  status: ImportRunStatus;
  statusLabel: string;
  /** 実行中のまま長くたっていて、止まっている可能性がある（isStalledImportRun）。 */
  stalled: boolean;
  triggerLabel: string;
  termsText: string;
  startedAt: string;
  finishedAt: string | null;
  resultText: string | null;
  errorMessage: string | null;
};

/** 止まっている可能性がある実行の表示名。 */
export const STALLED_IMPORT_RUN_LABEL = "止まっている可能性";

/** now は、止まっているかの判断に使う（画面を作った時刻）。 */
export function toImportRunView(
  run: {
    id: number;
    status: ImportRunStatus;
    trigger: ImportRunTrigger;
    target: ImportRunTarget;
    terms: SessionTerm[] | null;
    startedAt: string;
    finishedAt: string | null;
    result: Record<string, unknown> | null;
    errorMessage: string | null;
  },
  now: Date
): ImportRunView {
  const stalled = isStalledImportRun(run, now);
  return {
    id: run.id,
    status: run.status,
    statusLabel: stalled
      ? STALLED_IMPORT_RUN_LABEL
      : IMPORT_RUN_STATUS_LABELS[run.status],
    stalled,
    triggerLabel: IMPORT_RUN_TRIGGER_LABELS[run.trigger],
    termsText: describeImportTerms(run.terms, run.target),
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    resultText: describeImportRunResult(run.result),
    errorMessage: run.errorMessage,
  };
}

/** 取得記録を、画面に出す形にする。 */
export type FetchRecordView = {
  id: number;
  url: string;
  fetchedAt: string;
  pageKindLabel: string;
  outcome: FetchOutcome;
  outcomeLabel: string;
  httpStatus: number | null;
  changed: boolean | null;
  error: string | null;
  summaryText: string | null;
};

export function toFetchRecordView(record: {
  id: number;
  url: string;
  pageKind: FetchedPageKind;
  fetchedAt: string;
  httpStatus: number | null;
  changed: boolean | null;
  outcome: FetchOutcome;
  errorKind: string | null;
  errorMessage: string | null;
  summary: Record<string, unknown> | null;
}): FetchRecordView {
  return {
    id: record.id,
    url: record.url,
    fetchedAt: record.fetchedAt,
    pageKindLabel: FETCHED_PAGE_KIND_LABELS[record.pageKind],
    outcome: record.outcome,
    outcomeLabel: FETCH_OUTCOME_LABELS[record.outcome],
    httpStatus: record.httpStatus,
    changed: record.changed,
    error:
      record.errorKind || record.errorMessage
        ? [record.errorKind, record.errorMessage].filter(Boolean).join(": ")
        : null,
    summaryText: describeFetchSummary(record.pageKind, record.summary),
  };
}
