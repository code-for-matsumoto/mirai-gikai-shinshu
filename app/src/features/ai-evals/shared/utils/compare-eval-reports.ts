import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  EVAL_ASPECTS,
  type EvalCheckResult,
  type EvalReport,
} from "../types/eval-report.ts";
import { EVAL_ASPECT_LABELS, judgeScoreLabel } from "./eval-labels.ts";
import {
  formatCheckLine,
  formatJstTime,
  formatPassCount,
  tableCell,
} from "./eval-report-markdown.ts";
import {
  type PassCount,
  summarizeEvalCase,
  summarizeEvalReport,
} from "./eval-report-summary.ts";

/*
 * 2つの評価の結果（前と今回）を比べ、PR の本文に貼れる Markdown にする。
 * 確認は「ケース・scope・確認の名前」の組で突き合わせる。
 */

type CheckEntry = { caseId: string; check: EvalCheckResult };

function checkKey(caseId: string, check: EvalCheckResult): string {
  return `${caseId}\u0000${check.scope ?? ""}\u0000${check.id}`;
}

function indexChecks(report: EvalReport): Map<string, CheckEntry> {
  const map = new Map<string, CheckEntry>();
  for (const entry of report.cases) {
    for (const check of entry.checks) {
      map.set(checkKey(entry.caseId, check), { caseId: entry.caseId, check });
    }
  }
  return map;
}

export type EvalComparison = {
  /** 今回は落ち、前は通っていた確認。 */
  regressions: CheckEntry[];
  /** 今回は通り、前は落ちていた確認。 */
  improvements: CheckEntry[];
  /** 比べるときに気をつけること（ケース・採点の基準・モデルが変わったなど）。 */
  notes: string[];
};

/**
 * 前の結果を、今回流したケースだけにしぼる（一部のケースだけを流したときに、
 * 件数や割合を同じケースどうしで比べるため）。
 */
export function restrictToCases(
  previous: EvalReport,
  current: EvalReport
): EvalReport {
  const caseIds = new Set(current.cases.map((entry) => entry.caseId));
  return {
    ...previous,
    cases: previous.cases.filter((entry) => caseIds.has(entry.caseId)),
  };
}

export function compareEvalReports(
  previousReport: EvalReport,
  current: EvalReport
): EvalComparison {
  const previous = restrictToCases(previousReport, current);
  const before = indexChecks(previous);
  const after = indexChecks(current);
  const regressions: CheckEntry[] = [];
  const improvements: CheckEntry[] = [];
  for (const [key, entry] of after) {
    const old = before.get(key);
    if (!old) {
      continue;
    }
    if (old.check.passed && !entry.check.passed) {
      regressions.push(entry);
    } else if (!old.check.passed && entry.check.passed) {
      improvements.push(entry);
    }
  }
  const notes: string[] = [];
  if (previousReport.suite !== current.suite) {
    notes.push("評価の種類が違う結果を比べている");
  }
  if (previous.cases.length < previousReport.cases.length) {
    notes.push(
      `今回は、前の ${previousReport.cases.length} 件のうち ${previous.cases.length} 件のケースだけを流した。前の結果も、そのケースだけで数えた`
    );
  }
  const previousCases = new Map(
    previous.cases.map((entry) => [entry.caseId, entry])
  );
  const added = current.cases.filter(
    (entry) => !previousCases.has(entry.caseId)
  );
  if (added.length > 0) {
    notes.push(
      `前の結果にないケース: ${added.map((entry) => entry.caseId).join(", ")}`
    );
  }
  const changed = current.cases.filter((entry) => {
    const old = previousCases.get(entry.caseId);
    return old !== undefined && old.fingerprint !== entry.fingerprint;
  });
  if (changed.length > 0) {
    notes.push(
      `中身か、呼び出しの本文の組み立てが変わったケース: ${changed.map((entry) => entry.caseId).join(", ")}`
    );
  }
  if (previousReport.fingerprints.prompt !== current.fingerprints.prompt) {
    notes.push("下書きのプロンプト（指示）が変わった");
  }
  if (previousReport.models.generator !== current.models.generator) {
    notes.push(
      `生成のモデルが変わった（${previousReport.models.generator} → ${current.models.generator}）`
    );
  }
  if (
    previousReport.models.judge !== current.models.judge ||
    previousReport.fingerprints.rubric !== current.fingerprints.rubric
  ) {
    notes.push(
      "採点のモデルか採点の基準が変わった。採点の点は、そのままでは比べられない"
    );
  }
  const notFoundNow = [...before.keys()].filter((key) => !after.has(key));
  if (notFoundNow.length > 0) {
    notes.push(
      `同じケースで、前にあって今回ない確認が ${notFoundNow.length} 件ある（生成の失敗・確認の変更・採点の失敗など）`
    );
  }
  return { regressions, improvements, notes };
}

function rate(count: PassCount): number | null {
  return count.total === 0 ? null : count.passed / count.total;
}

/** 通った割合の差（ポイント）。 */
function rateDiff(before: PassCount, after: PassCount): string {
  const a = rate(before);
  const b = rate(after);
  if (a === null || b === null) {
    return "-";
  }
  const diff = (b - a) * 100;
  return `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}pt`;
}

function numberDiff(before: number | undefined, after: number | undefined) {
  if (before === undefined || after === undefined) {
    return "-";
  }
  const diff = Math.round((after - before) * 100) / 100;
  return `${diff >= 0 ? "+" : ""}${diff}`;
}

function totalCost(report: EvalReport): number | null {
  const { generation, judge } = summarizeEvalReport(report).costMicroUsd;
  return generation === null && judge === null
    ? null
    : (generation ?? 0) + (judge ?? 0);
}

export function formatEvalComparisonMarkdown(
  previousReport: EvalReport,
  current: EvalReport
): string {
  const comparison = compareEvalReports(previousReport, current);
  const previous = restrictToCases(previousReport, current);
  const before = summarizeEvalReport(previous);
  const after = summarizeEvalReport(current);
  const judgeKeys = [
    ...new Set([...Object.keys(before.judge), ...Object.keys(after.judge)]),
  ];
  const lines: string[] = [`## 前の結果との比べ（${current.suite}）`, ""];
  if (comparison.notes.length > 0) {
    lines.push(...comparison.notes.map((note) => `- ${note}`), "");
  }
  lines.push(
    "| 項目 | 前 | 今回 | 差 |",
    "|---|---|---|---|",
    `| 実行した時刻 | ${formatJstTime(previous.createdAt)} | ${formatJstTime(current.createdAt)} | |`,
    `| 生成のモデル | ${previous.models.generator} | ${current.models.generator} | |`,
    `| プロンプトの目印 | \`${previous.fingerprints.prompt}\` | \`${current.fingerprints.prompt}\` | ${previous.fingerprints.prompt === current.fingerprints.prompt ? "同じ" : "変わった"} |`,
    `| 通った確認 | ${formatPassCount(before.checks)} | ${formatPassCount(after.checks)} | ${rateDiff(before.checks, after.checks)} |`,
    ...EVAL_ASPECTS.map(
      (aspect) =>
        `| ${EVAL_ASPECT_LABELS[aspect]} | ${formatPassCount(before.byAspect[aspect])} | ${formatPassCount(after.byAspect[aspect])} | ${rateDiff(before.byAspect[aspect], after.byAspect[aspect])} |`
    ),
    ...judgeKeys.map(
      (key) =>
        `| 採点: ${judgeScoreLabel(key)} | ${before.judge[key] ?? "-"} | ${after.judge[key] ?? "-"} | ${numberDiff(before.judge[key], after.judge[key])} |`
    ),
    `| 失敗したケース | ${before.failed} | ${after.failed} | |`,
    `| 費用の目安 | ${formatMicroUsd(totalCost(previous))} | ${formatMicroUsd(totalCost(current))} | |`,
    "",
    "### ケースごとの通った確認",
    "",
    "| ケース | 前 | 今回 | 差 |",
    "|---|---|---|---|"
  );
  const previousCases = new Map(
    previous.cases.map((entry) => [entry.caseId, entry])
  );
  for (const entry of current.cases) {
    const old = previousCases.get(entry.caseId);
    const now = summarizeEvalCase(entry).checks;
    const was = old ? summarizeEvalCase(old).checks : null;
    lines.push(
      `| ${tableCell(entry.caseId)} | ${was ? formatPassCount(was) : "（前はない）"} | ${formatPassCount(now)} | ${was ? rateDiff(was, now) : "-"} |`
    );
  }
  lines.push("", "### 新しく落ちた確認", "");
  lines.push(
    ...(comparison.regressions.length > 0
      ? comparison.regressions.map(({ caseId, check }) =>
          formatCheckLine(caseId, check)
        )
      : ["なし"])
  );
  lines.push("", "### 新しく通った確認", "");
  lines.push(
    ...(comparison.improvements.length > 0
      ? comparison.improvements.map(({ caseId, check }) =>
          formatCheckLine(caseId, check)
        )
      : ["なし"])
  );
  return `${lines.join("\n")}\n`;
}
