import { describe, expect, it } from "vitest";
import { EXPLANATION_EVAL_CASES } from "../data/explanation-eval-cases.ts";
import type { ExplanationEvalCase } from "../types/explanation-eval-case.ts";
import {
  BAD_CASE_DAMAGES_DRAFT,
  GOOD_CASE_DAMAGES_DRAFT,
} from "./fixtures/case-damages-drafts.ts";
import {
  caseSourceTexts,
  scoreExplanationDraft,
} from "./score-explanation-draft.ts";

function findCase(id: string): ExplanationEvalCase {
  const found = EXPLANATION_EVAL_CASES.find((evalCase) => evalCase.id === id);
  if (!found) {
    throw new Error(`ケースがない: ${id}`);
  }
  return found;
}

const CASE_DAMAGES = findCase("case-damages");

function failedIds(
  results: ReturnType<typeof scoreExplanationDraft>,
  scope: string | null
): string[] {
  return results
    .filter((result) => result.scope === scope && !result.passed)
    .map((result) => result.id);
}

describe("caseSourceTexts", () => {
  it("出典0に議案の情報、出典1からに資料の本文を並べる", () => {
    const texts = caseSourceTexts(CASE_DAMAGES);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain("件名: 損害賠償の額を定めることについて");
    expect(texts[0]).toContain("「原案可決」");
    expect(texts[1]).toContain("312万4,000円");
  });
});

describe("scoreExplanationDraft", () => {
  it("決まりを守った下書きは、すべての確認を通る", () => {
    const results = scoreExplanationDraft(
      CASE_DAMAGES,
      GOOD_CASE_DAMAGES_DRAFT
    );
    expect(results.filter((result) => !result.passed)).toEqual([]);
    // 取り込める形かの確認は1つ、ほかは詳しさごと。
    expect(results.filter((result) => result.scope === null)).toHaveLength(1);
    const standardIds = results
      .filter((result) => result.scope === "standard")
      .map((result) => result.id);
    expect(standardIds).toEqual(
      expect.arrayContaining([
        "required:amount",
        "required:road",
        "required:result",
        "prohibited:no-private-name",
        "prohibited:diet-terms",
        "neutrality:evaluative-terms",
        "neutrality:subjectless",
        "numbers:in-sources",
        "faithfulness:excerpts-found",
        "faithfulness:claims-have-sources",
        "faithfulness:not-copied",
        "readability:headline-length",
        "readability:summary-length",
        "readability:body-length",
        "readability:sentence-length",
        "readability:headings",
        "format:no-markup",
        "format:no-meta",
      ])
    );
    // 「くわしく」だけの期待は、「ふつう」では確かめない。
    expect(standardIds).not.toContain("required:patrol");
    expect(
      results
        .filter((result) => result.scope === "detailed")
        .map((result) => result.id)
    ).toContain("required:patrol");
  });

  it("決まりを破った下書きは、破ったところの確認を落とす", () => {
    const results = scoreExplanationDraft(CASE_DAMAGES, BAD_CASE_DAMAGES_DRAFT);
    expect(failedIds(results, "standard").sort()).toEqual(
      [
        "required:amount",
        "required:road",
        "required:result",
        "prohibited:no-private-name",
        "prohibited:diet-terms",
        "neutrality:evaluative-terms",
        "numbers:in-sources",
        "faithfulness:excerpts-found",
        "readability:body-length",
        "readability:sentence-length",
        "format:no-markup",
        "format:no-meta",
      ].sort()
    );
    expect(failedIds(results, "detailed")).toEqual([]);
    const markup = results.find(
      (result) =>
        result.scope === "standard" && result.id === "format:no-markup"
    );
    expect(markup?.value).toBeGreaterThan(0);
  });

  it("結果の文には、こちらで決めた文だけを入れる（下書きの文を入れない）", () => {
    const results = scoreExplanationDraft(CASE_DAMAGES, BAD_CASE_DAMAGES_DRAFT);
    const serialized = JSON.stringify(results);
    expect(serialized).not.toContain("甲野");
    expect(serialized).not.toContain("画期的な賠償");
    expect(serialized).not.toContain("500万円の予算");
  });

  it("審議中の議案で、決まったように書くと落とす", () => {
    const pending = findCase("ordinance-new-pending");
    const draft = structuredClone(GOOD_CASE_DAMAGES_DRAFT);
    draft.standard.summary = "ため池の届け出の条例案です。";
    draft.standard.body = "この条例案は、県議会で可決されました。";
    const results = scoreExplanationDraft(pending, draft);
    const decided = results.find(
      (result) =>
        result.scope === "standard" &&
        result.id === "prohibited:decided-while-pending"
    );
    expect(decided).toMatchObject({ passed: false, value: 1 });
    // 結果がないので、結果の語を求める確認はない。
    expect(results.some((result) => result.id === "required:result")).toBe(
      false
    );
  });

  it("出典の中にある語は、評価の語として数えない（引用のことがあるため）", () => {
    const opinion = findCase("opinion-member");
    const draft = structuredClone(GOOD_CASE_DAMAGES_DRAFT);
    // 「法案」はこの出典にないので数え、「改善」もない。出典にある語（補助）は、もとより対象外。
    draft.standard.body = "意見書は、国の補助の制度を求めています。";
    const results = scoreExplanationDraft(opinion, draft);
    expect(
      results.find(
        (result) =>
          result.scope === "standard" &&
          result.id === "neutrality:evaluative-terms"
      )?.passed
    ).toBe(true);
  });

  it("出典の文をそのまま並べると、写しとして落とす", () => {
    const draft = structuredClone(GOOD_CASE_DAMAGES_DRAFT);
    draft.standard.body = caseSourceTexts(CASE_DAMAGES)[1];
    const results = scoreExplanationDraft(CASE_DAMAGES, draft);
    expect(
      results.find(
        (result) =>
          result.scope === "standard" && result.id === "faithfulness:not-copied"
      )
    ).toMatchObject({ passed: false });
  });

  it("サイトが取り込めない形（空の欄）なら、取り込める形かの確認を落とす", () => {
    const draft = structuredClone(GOOD_CASE_DAMAGES_DRAFT);
    draft.detailed.summary = "";
    const results = scoreExplanationDraft(CASE_DAMAGES, draft);
    expect(results[0]).toMatchObject({
      id: "format:accepted",
      scope: null,
      passed: false,
      value: 1,
    });
  });
});
