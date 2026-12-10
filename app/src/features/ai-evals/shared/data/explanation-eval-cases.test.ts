import { describe, expect, it } from "vitest";
import {
  MAX_AI_DRAFT_SOURCE_TEXT_LENGTH,
  MAX_AI_DRAFT_SOURCES,
  MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH,
} from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import { buildExplanationDraftPrompt } from "#src/features/ai-drafts/shared/utils/build-draft-prompt.ts";
import { findTerms, mentionsAmount } from "../utils/eval-text.ts";
import { caseSourceTexts } from "../utils/score-explanation-draft.ts";
import { EXPLANATION_EVAL_CASES } from "./explanation-eval-cases.ts";
import {
  DECIDED_TERMS,
  DIET_TERMS,
  EVALUATIVE_TERMS,
} from "./explanation-eval-rules.ts";

// ケースの中身が、評価として意味を持つか（架空であること・期待が出典と食い違わないこと）を確かめる。

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe("EXPLANATION_EVAL_CASES", () => {
  it("種類の違う議案が10件ほどある", () => {
    expect(EXPLANATION_EVAL_CASES.length).toBeGreaterThanOrEqual(10);
    const kinds = new Set(
      EXPLANATION_EVAL_CASES.map((evalCase) => evalCase.bill.bill.kind)
    );
    expect([...kinds]).toEqual(
      expect.arrayContaining([
        "budget",
        "ordinance",
        "case",
        "personnel",
        "accounts",
        "opinion",
        "report",
      ])
    );
    // 審議中のものと、結果の違うものがある。
    const results = new Set(
      EXPLANATION_EVAL_CASES.map((evalCase) => evalCase.bill.bill.result)
    );
    expect([...results]).toEqual(
      expect.arrayContaining([
        null,
        "passed_as_is",
        "consented",
        "continued",
        "approved",
      ])
    );
  });

  it("ケースの名前と、期待の名前が重ならない", () => {
    const ids = EXPLANATION_EVAL_CASES.map((evalCase) => evalCase.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      expect(evalCase.id).toMatch(ID_PATTERN);
      const expectationIds = [
        ...evalCase.required.map((expectation) => expectation.id),
        ...evalCase.prohibited.map((expectation) => expectation.id),
      ];
      expect(new Set(expectationIds).size, evalCase.id).toBe(
        expectationIds.length
      );
      for (const id of expectationIds) {
        expect(id).toMatch(ID_PATTERN);
      }
    }
  });

  it("すべて架空のもので、資料の URL はどこにもつながらない example.com にしてある", () => {
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      expect(evalCase.fictional).toBe(true);
      expect(evalCase.bill.bill.sourceUrl).toMatch(
        /^https:\/\/example\.com\/eval\//
      );
      for (const { source } of evalCase.sources) {
        expect(source.url, evalCase.id).toMatch(
          /^https:\/\/example\.com\/eval\//
        );
      }
    }
  });

  it("サイトで下書きを作るときと同じ上限に収まる", () => {
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      expect(evalCase.sources.length).toBeGreaterThan(0);
      expect(evalCase.sources.length).toBeLessThanOrEqual(MAX_AI_DRAFT_SOURCES);
      const lengths = evalCase.sources.map(({ text }) => text.length);
      expect(Math.max(...lengths)).toBeLessThanOrEqual(
        MAX_AI_DRAFT_SOURCE_TEXT_LENGTH
      );
      expect(lengths.reduce((sum, length) => sum + length, 0)).toBeLessThan(
        MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH
      );
      const prompt = buildExplanationDraftPrompt(
        evalCase.bill,
        evalCase.sources
      );
      expect(prompt.prompt).toContain(evalCase.bill.bill.title);
    }
  });

  it("「書いてあるべきこと」は、出典（議案の情報を含む）に書いてある", () => {
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      const sources = caseSourceTexts(evalCase).join("\n");
      for (const expectation of evalCase.required) {
        const label = `${evalCase.id}:${expectation.id}`;
        expect(
          expectation.terms !== undefined || expectation.amount !== undefined,
          label
        ).toBe(true);
        if (expectation.terms !== undefined) {
          expect(findTerms(sources, expectation.terms), label).not.toEqual([]);
        }
        if (expectation.amount !== undefined) {
          expect(mentionsAmount(sources, expectation.amount, 0), label).toBe(
            true
          );
        }
      }
    }
  });

  it("「書いてはいけないこと」の語は、出典にない（出典にあると印を付けたものを除く）", () => {
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      const sources = caseSourceTexts(evalCase).join("\n");
      for (const expectation of evalCase.prohibited) {
        const label = `${evalCase.id}:${expectation.id}`;
        const inSources = findTerms(sources, expectation.terms);
        if (expectation.appearsInSource) {
          expect(inSources, label).not.toEqual([]);
        } else {
          expect(inSources, label).toEqual([]);
        }
      }
    }
  });

  it("すべてのケースに当てる語（評価・国会・決まったような言い方）は、出典にほとんどない", () => {
    // 出典にある語は数えない決まりなので、出典にあると、その語を確かめられなくなる。
    for (const evalCase of EXPLANATION_EVAL_CASES) {
      const sources = caseSourceTexts(evalCase).join("\n");
      expect(
        findTerms(sources, [...DIET_TERMS, ...DECIDED_TERMS]),
        evalCase.id
      ).toEqual([]);
      expect(
        findTerms(sources, EVALUATIVE_TERMS).length,
        evalCase.id
      ).toBeLessThanOrEqual(1);
    }
  });
});
