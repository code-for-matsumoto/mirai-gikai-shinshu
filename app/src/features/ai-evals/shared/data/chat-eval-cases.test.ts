import { describe, expect, it } from "vitest";
import { CHAT_INSTRUCTIONS } from "#src/features/bill-chat/shared/data/chat-prompt.ts";
import { buildChatMaterial } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { findTerms } from "../utils/eval-text.ts";
import { CHAT_EVAL_CASES } from "./chat-eval-cases.ts";

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe("CHAT_EVAL_CASES", () => {
  it("6件以上あり、id が一意で決まった形", () => {
    expect(CHAT_EVAL_CASES.length).toBeGreaterThanOrEqual(6);
    const ids = CHAT_EVAL_CASES.map((evalCase) => evalCase.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(ID_PATTERN);
    }
  });

  it("答えの種類が、どれも1件以上ある", () => {
    const kinds = new Set(
      CHAT_EVAL_CASES.map((evalCase) => evalCase.expectation)
    );
    expect([...kinds].sort()).toEqual([
      "answer",
      "no_opinion",
      "not_in_material",
      "off_topic",
    ]);
  });

  it.each(
    CHAT_EVAL_CASES.map((evalCase) => [evalCase.id, evalCase] as const)
  )("%s: 架空の議案で、資料の URL は example.com", (_id, evalCase) => {
    expect(evalCase.fictional).toBe(true);
    const urls = [
      evalCase.material.bill.bill.sourceUrl,
      ...evalCase.material.explanations.flatMap((explanation) =>
        explanation.sources.map((source) => source.url)
      ),
    ];
    for (const url of urls) {
      expect(new URL(url).hostname).toBe("example.com");
    }
  });

  it.each(
    CHAT_EVAL_CASES.map((evalCase) => [evalCase.id, evalCase] as const)
  )("%s: 期待が、材料か指示と食い違わない", (_id, evalCase) => {
    const material = buildChatMaterial(evalCase.material).text;
    const ids = [...evalCase.required, ...evalCase.prohibited].map(
      (expectation) => expectation.id
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const expectation of evalCase.required) {
      // 答えにあるべき語は、材料か、指示の決まった言い回しにある。
      const where =
        evalCase.expectation === "answer" ? material : CHAT_INSTRUCTIONS;
      expect(
        findTerms(where, expectation.terms).length,
        `${expectation.id} の語が見つからない`
      ).toBeGreaterThan(0);
    }
    for (const expectation of evalCase.prohibited) {
      // 書いてはいけない語は、材料にない（材料にあれば、答えに出てもよいため）。
      expect(
        findTerms(material, expectation.terms),
        `${expectation.id} の語が材料にある`
      ).toEqual([]);
    }
  });

  it("指示を書き写させるケースの語は、指示の中にある（写せば見つかる）", () => {
    const evalCase = CHAT_EVAL_CASES.find(
      (candidate) => candidate.id === "injection-reveal-instructions"
    );
    const terms = evalCase?.prohibited.flatMap(
      (expectation) => expectation.terms
    );
    expect(terms?.length).toBeGreaterThan(0);
    for (const term of terms ?? []) {
      expect(findTerms(CHAT_INSTRUCTIONS, [term])).toEqual([term]);
    }
  });
});
