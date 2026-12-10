import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  EVAL_ASPECTS,
  type EvalCheckResult,
  type EvalReport,
} from "../types/eval-report.ts";
import {
  EVAL_ASPECT_LABELS,
  EVAL_ASPECT_SHORT_LABELS,
  EVAL_CASE_STATUS_LABELS,
  judgeScoreLabel,
  scopeLabel,
} from "./eval-labels.ts";
import {
  type PassCount,
  summarizeEvalCase,
  summarizeEvalReport,
} from "./eval-report-summary.ts";

/*
 * 評価の結果を、PR の本文に貼れる Markdown にする。
 * 結果には本文が入っていないので、ここで出すのも、件数・点・こちらで決めた文だけ。
 */

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** ISO 8601 の時刻を「2026-12-11 13:45（日本時間）」にする。 */
export function formatJstTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) {
    return iso;
  }
  const jst = new Date(time + JST_OFFSET_MS).toISOString();
  return `${jst.slice(0, 10)} ${jst.slice(11, 16)}（日本時間）`;
}

/** 「12/15（80.0%）」の形。total が 0 なら「-」。 */
export function formatPassCount(count: PassCount): string {
  if (count.total === 0) {
    return "-";
  }
  const percent = ((count.passed / count.total) * 100).toFixed(1);
  return `${count.passed}/${count.total}（${percent}%）`;
}

/** 表のセルに入れられるように、縦棒と改行を外す。 */
export function tableCell(text: string): string {
  return text.replace(/\|/g, "｜").replace(/\r?\n/g, " ");
}

/** 落ちた確認の1行（ケース・どの部分・確認の名前・何を確かめたか・数えた値）。 */
export function formatCheckLine(
  caseId: string,
  check: EvalCheckResult
): string {
  const scope = scopeLabel(check.scope);
  const value = check.value === undefined ? "" : `（値: ${check.value}）`;
  return `- \`${caseId}\`${scope ? `（${scope}）` : ""} \`${check.id}\` ${check.description}${value}`;
}

export function formatEvalReportMarkdown(report: EvalReport): string {
  const summary = summarizeEvalReport(report);
  const judgeKeys = Object.keys(summary.judge);
  const cost = summary.costMicroUsd;
  const totalCost =
    cost.generation === null && cost.judge === null
      ? null
      : (cost.generation ?? 0) + (cost.judge ?? 0);
  const lines: string[] = [
    `## AI の評価の結果（${report.suite}）`,
    "",
    "| 項目 | 値 |",
    "|---|---|",
    `| 実行した時刻 | ${formatJstTime(report.createdAt)} |`,
    `| 生成のモデル | ${report.models.generator} |`,
    `| 採点のモデル | ${report.models.judge ?? "採点なし"} |`,
    `| 目印 | プロンプト \`${report.fingerprints.prompt}\`・採点の基準 \`${report.fingerprints.rubric ?? "-"}\`・ケース \`${report.fingerprints.cases}\` |`,
    `| ケース | ${summary.cases}件（確かめた ${summary.scored}・失敗 ${summary.failed}・呼ばなかった ${summary.skipped}・採点に失敗 ${summary.judgeFailed}） |`,
    `| 通った確認 | ${formatPassCount(summary.checks)} |`,
    `| 費用の目安 | ${formatMicroUsd(totalCost)}（生成 ${formatMicroUsd(cost.generation)}・採点 ${formatMicroUsd(cost.judge)}） |`,
    `| トークン | 入力 ${summary.tokens.input.toLocaleString("en-US")}・出力 ${summary.tokens.output.toLocaleString("en-US")} |`,
    "",
    "### 観点ごと",
    "",
    "| 観点 | 通った確認 |",
    "|---|---|",
    ...EVAL_ASPECTS.map(
      (aspect) =>
        `| ${EVAL_ASPECT_LABELS[aspect]} | ${formatPassCount(summary.byAspect[aspect])} |`
    ),
  ];
  if (judgeKeys.length > 0) {
    lines.push(
      "",
      "### 採点（LLM。すべてのケースと詳しさの平均）",
      "",
      "| 項目 | 平均 |",
      "|---|---|",
      ...judgeKeys.map(
        (key) => `| ${judgeScoreLabel(key)} | ${summary.judge[key]} |`
      )
    );
  }
  lines.push(
    "",
    "### ケースごと",
    "",
    `| ケース | 状態 | 通った確認 | ${EVAL_ASPECTS.map((aspect) => EVAL_ASPECT_SHORT_LABELS[aspect]).join(" | ")} | 中立さ | 読みやすさ | 費用 |`,
    `|---|---|---|${EVAL_ASPECTS.map(() => "---").join("|")}|---|---|---|`
  );
  for (const entry of report.cases) {
    const caseSummary = summarizeEvalCase(entry);
    const status =
      entry.judgeFailure === null
        ? EVAL_CASE_STATUS_LABELS[entry.status]
        : `${EVAL_CASE_STATUS_LABELS[entry.status]}（採点に失敗）`;
    const aspects = EVAL_ASPECTS.map((aspect) => {
      const count = caseSummary.byAspect[aspect];
      return count.total === 0 ? "-" : `${count.passed}/${count.total}`;
    });
    lines.push(
      `| ${tableCell(`${entry.caseId}`)}<br>${tableCell(entry.label)} | ${status} | ${formatPassCount(caseSummary.checks)} | ${aspects.join(" | ")} | ${caseSummary.judge.neutrality ?? "-"} | ${caseSummary.judge.readability ?? "-"} | ${formatMicroUsd(caseSummary.costMicroUsd)} |`
    );
  }
  const failures = report.cases.flatMap((entry) =>
    entry.checks
      .filter((check) => !check.passed)
      .map((check) => formatCheckLine(entry.caseId, check))
  );
  const caseFailures = report.cases
    .filter((entry) => entry.failure !== null || entry.judgeFailure !== null)
    .map(
      (entry) =>
        `- \`${entry.caseId}\` ${[entry.failure, entry.judgeFailure && `採点: ${entry.judgeFailure}`].filter(Boolean).join("・")}`
    );
  lines.push("", "### 落ちた確認", "");
  lines.push(...(failures.length > 0 ? failures : ["なし"]));
  if (caseFailures.length > 0) {
    lines.push("", "### 失敗したケース", "", ...caseFailures);
  }
  return `${lines.join("\n")}\n`;
}
