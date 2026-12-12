import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  INTERVIEW_REPORT_FEW_RESPONSES,
  INTERVIEW_REPORT_NO_STANCE,
  type InterviewReportContent,
  type InterviewReportPrevalence,
  type InterviewReportStanceKey,
  type InterviewReportStats,
} from "../types/interview-report-values.ts";
import {
  INTERVIEW_NO_STANCE_LABEL,
  INTERVIEW_STANCE_LABELS,
} from "./interview-labels.ts";
import { INTERVIEW_REPORT_STANCE_KEYS } from "./interview-report-material.ts";

/*
 * 集計レポートを画面に出すための、表示名と整形（純粋関数）。公開ページと管理画面で使う。
 */

/** 主な声の多さの表示名（件数ではなく、決まった言い方）。 */
export const INTERVIEW_REPORT_PREVALENCE_LABELS: Record<
  InterviewReportPrevalence,
  string
> = {
  many: "多くの回答",
  some: "いくつかの回答",
  few: "少数の回答",
};

/** 立場の表示名（選ばなかった回答を含む）。 */
export function interviewReportStanceLabel(
  key: InterviewReportStanceKey
): string {
  return key === INTERVIEW_REPORT_NO_STANCE
    ? INTERVIEW_NO_STANCE_LABEL
    : INTERVIEW_STANCE_LABELS[key];
}

/** 立場ごとの件数を、決まった順に並べる（0件の立場も出す）。 */
export function interviewReportStanceRows(
  stats: InterviewReportStats
): { key: InterviewReportStanceKey; label: string; count: number }[] {
  return INTERVIEW_REPORT_STANCE_KEYS.map((key) => ({
    key,
    label: interviewReportStanceLabel(key),
    count: stats.stanceCounts[key] ?? 0,
  }));
}

/**
 * 材料にした回答を受け付けた期間（日本時間の日付）。「令和8年12月9日〜令和8年12月11日」。
 * 同じ日なら1つだけ。
 */
export function formatInterviewReportPeriod(
  stats: Pick<InterviewReportStats, "firstSubmittedAt" | "lastSubmittedAt">
): string {
  const first = isoTimestampToJapanDate(stats.firstSubmittedAt);
  const last = isoTimestampToJapanDate(stats.lastSubmittedAt);
  if (first === null || last === null) {
    return "—";
  }
  return first === last
    ? formatJapaneseDate(first)
    : `${formatJapaneseDate(first)}〜${formatJapaneseDate(last)}`;
}

/** 材料が少ない（INTERVIEW_REPORT_FEW_RESPONSES 件より少ない）か。 */
export function hasFewReportResponses(
  stats: Pick<InterviewReportStats, "responseCount">
): boolean {
  return stats.responseCount < INTERVIEW_REPORT_FEW_RESPONSES;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 公開しているレポートに、公開していない直し（書きかけの版との違い）があるか。 */
export function hasUnpublishedReportChanges(report: {
  publishStatus: string;
  content: InterviewReportContent;
  stats: InterviewReportStats;
  publishedContent: InterviewReportContent | null;
  publishedStats: InterviewReportStats | null;
}): boolean {
  return (
    report.publishStatus === "published" &&
    (!sameJson(report.content, report.publishedContent) ||
      !sameJson(report.stats, report.publishedStats))
  );
}
