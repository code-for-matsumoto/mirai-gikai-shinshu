import { describe, expect, it } from "vitest";
import { findGlossaryEntry } from "#src/features/glossary/shared/utils/find-glossary-entry.ts";
import { BILL_KINDS, BILL_RESULTS } from "../types/bill-values.ts";
import { glossaryTermForBillKind } from "./bill-glossary-terms.ts";
import { BILL_RESULT_LABELS } from "./bill-labels.ts";

describe("glossaryTermForBillKind", () => {
  it("予算は、件名で補正予算と当初予算を見分ける", () => {
    expect(
      glossaryTermForBillKind(
        "budget",
        "令和８年度長野県一般会計補正予算（第３号）案"
      )
    ).toBe("補正予算");
    expect(
      glossaryTermForBillKind("budget", "令和８年度長野県一般会計予算案")
    ).toBe("当初予算");
  });

  it("報告は、専決処分の報告だけを専決処分に結びつける", () => {
    expect(glossaryTermForBillKind("report", "訴えの提起の専決処分報告")).toBe(
      "専決処分"
    );
    expect(
      glossaryTermForBillKind(
        "report",
        "令和７年度長野県一般会計予算の繰越しについて報告"
      )
    ).toBeNull();
  });

  it("返す語は、すべて用語集にある", () => {
    for (const kind of BILL_KINDS) {
      const term = glossaryTermForBillKind(kind, "専決処分報告");
      if (term !== null) {
        expect(findGlossaryEntry(term), `${kind} → ${term}`).toBeDefined();
      }
    }
  });
});

describe("議決の結果の表示名", () => {
  // 詳細のページで、結果の語を用語集へのリンクにする。用語集にない語は文字だけになる。
  it("主な結果の語は、用語集にある", () => {
    const linked = BILL_RESULTS.filter((result) =>
      findGlossaryEntry(BILL_RESULT_LABELS[result])
    );
    expect(linked).toEqual(
      expect.arrayContaining([
        "passed",
        "passed_as_is",
        "passed_amended",
        "rejected",
        "consented",
        "approved",
        "certified",
        "continued",
      ])
    );
  });
});
