import { describe, expect, it } from "vitest";
import { evalReportSchema } from "../types/eval-report.ts";
import {
  formatEvalReportMarkdown,
  formatJstTime,
  formatPassCount,
  tableCell,
} from "./eval-report-markdown.ts";
import { summarizeEvalReport } from "./eval-report-summary.ts";
import { CURRENT_REPORT } from "./fixtures/sample-eval-reports.ts";

describe("summarizeEvalReport", () => {
  it("ケースの状態・観点ごとの通った数・採点の平均・費用・トークンをまとめる", () => {
    const summary = summarizeEvalReport(CURRENT_REPORT);
    expect(summary).toMatchObject({
      cases: 3,
      scored: 2,
      failed: 1,
      skipped: 0,
      judgeFailed: 0,
      checks: { passed: 3, total: 4 },
      costMicroUsd: { generation: 120_000, judge: 40_000 },
      tokens: { input: 16_000, output: 24_000 },
    });
    expect(summary.byAspect.required).toEqual({ passed: 1, total: 2 });
    expect(summary.byAspect.neutrality).toEqual({ passed: 2, total: 2 });
    expect(summary.byAspect.format).toEqual({ passed: 0, total: 0 });
    expect(summary.judge).toEqual({
      neutrality: 4.5,
      readability: 4,
      unsupportedStatements: 0,
    });
  });
});

describe("formatJstTime", () => {
  it("日本時間の時刻にする", () => {
    expect(formatJstTime("2026-12-11T04:30:00.000Z")).toBe(
      "2026-12-11 13:30（日本時間）"
    );
  });
});

describe("formatPassCount", () => {
  it("通った数と割合を出し、確認がなければ「-」", () => {
    expect(formatPassCount({ passed: 3, total: 4 })).toBe("3/4（75.0%）");
    expect(formatPassCount({ passed: 0, total: 0 })).toBe("-");
  });
});

describe("tableCell", () => {
  it("縦棒と改行を表の中で使える形にする", () => {
    expect(tableCell("a|b\nc")).toBe("a｜b c");
  });
});

describe("formatEvalReportMarkdown", () => {
  it("PR に貼れる表と、落ちた確認・失敗したケースの一覧を出す", () => {
    const markdown = formatEvalReportMarkdown(CURRENT_REPORT);
    expect(markdown).toContain("## AI の評価の結果（explanation-draft）");
    expect(markdown).toContain("| 通った確認 | 3/4（75.0%） |");
    expect(markdown).toContain("| 書いてあるべきこと | 1/2（50.0%） |");
    expect(markdown).toContain("| 中立さ（1〜5） | 4.5 |");
    expect(markdown).toContain(
      "| 費用の目安 | $0.1600（生成 $0.1200・採点 $0.0400） |"
    );
    expect(markdown).toContain(
      "- `case-b`（ふつう） `required:amount` required:amount の説明（値: 1）"
    );
    expect(markdown).toContain(
      "- `case-c` LLM の呼び出しに失敗した（APICallError、HTTP 529）"
    );
    expect(markdown).toContain("| case-c<br>case-c の説明 | 生成に失敗 |");
  });

  it("JSON にしても、読み直せる形のまま", () => {
    const json = JSON.parse(JSON.stringify(CURRENT_REPORT));
    expect(evalReportSchema.parse(json)).toEqual(CURRENT_REPORT);
  });
});
