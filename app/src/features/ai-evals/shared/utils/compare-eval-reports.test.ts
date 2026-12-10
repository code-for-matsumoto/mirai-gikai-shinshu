import { describe, expect, it } from "vitest";
import {
  compareEvalReports,
  formatEvalComparisonMarkdown,
} from "./compare-eval-reports.ts";
import {
  CURRENT_REPORT,
  PREVIOUS_REPORT,
} from "./fixtures/sample-eval-reports.ts";

describe("compareEvalReports", () => {
  it("ケース・scope・確認の名前で突き合わせ、新しく落ちたものと通ったものを返す", () => {
    const comparison = compareEvalReports(PREVIOUS_REPORT, CURRENT_REPORT);
    expect(
      comparison.regressions.map(({ caseId, check }) => `${caseId}:${check.id}`)
    ).toEqual(["case-b:required:amount"]);
    expect(
      comparison.improvements.map(
        ({ caseId, check }) => `${caseId}:${check.id}`
      )
    ).toEqual(["case-a:neutrality:evaluative-terms"]);
    expect(comparison.notes).toEqual([
      "前の結果にないケース: case-c",
      "下書きのプロンプト（指示）が変わった",
    ]);
  });

  it("一部のケースだけを流したときは、前の結果も同じケースだけで比べる", () => {
    const comparison = compareEvalReports(PREVIOUS_REPORT, {
      ...PREVIOUS_REPORT,
      models: { generator: "claude-opus-5-5", judge: "claude-haiku-5-5" },
      cases: PREVIOUS_REPORT.cases.slice(0, 1),
    });
    expect(comparison.notes).toEqual([
      "今回は、前の 2 件のうち 1 件のケースだけを流した。前の結果も、そのケースだけで数えた",
      "生成のモデルが変わった（claude-sonnet-5-5 → claude-opus-5-5）",
      "採点のモデルか採点の基準が変わった。採点の点は、そのままでは比べられない",
    ]);
    expect(
      formatEvalComparisonMarkdown(PREVIOUS_REPORT, {
        ...PREVIOUS_REPORT,
        cases: PREVIOUS_REPORT.cases.slice(0, 1),
      })
    ).toContain("| 通った確認 | 1/2（50.0%） | 1/2（50.0%） | +0.0pt |");
  });

  it("ケースの中身が変わったもの・確認がなくなったものを知らせる", () => {
    const [caseA, caseB] = PREVIOUS_REPORT.cases;
    const comparison = compareEvalReports(PREVIOUS_REPORT, {
      ...PREVIOUS_REPORT,
      cases: [
        { ...caseA, fingerprint: "changed" },
        { ...caseB, checks: [] },
      ],
    });
    expect(comparison.notes).toEqual([
      "中身か、呼び出しの本文の組み立てが変わったケース: case-a",
      "同じケースで、前にあって今回ない確認が 2 件ある（生成の失敗・確認の変更・採点の失敗など）",
    ]);
  });
});

describe("formatEvalComparisonMarkdown", () => {
  it("前と今回の数・差と、ケースごとの通った確認・変わった確認を出す", () => {
    const markdown = formatEvalComparisonMarkdown(
      PREVIOUS_REPORT,
      CURRENT_REPORT
    );
    expect(markdown).toContain("## 前の結果との比べ（explanation-draft）");
    expect(markdown).toContain(
      "| 通った確認 | 3/4（75.0%） | 3/4（75.0%） | +0.0pt |"
    );
    expect(markdown).toContain(
      "| プロンプトの目印 | `aaaaaaaaaaaa` | `bbbbbbbbbbbb` | 変わった |"
    );
    expect(markdown).toContain("| 採点: 中立さ（1〜5） | 4 | 4.5 | +0.5 |");
    expect(markdown).toContain(
      "| case-a | 1/2（50.0%） | 2/2（100.0%） | +50.0pt |"
    );
    expect(markdown).toContain("| case-c | （前はない） | - | - |");
    expect(markdown).toContain(
      "### 新しく落ちた確認\n\n- `case-b`（ふつう） `required:amount`"
    );
    expect(markdown).toContain(
      "### 新しく通った確認\n\n- `case-a`（ふつう） `neutrality:evaluative-terms`"
    );
  });
});
