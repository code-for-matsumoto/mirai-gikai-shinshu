import { describe, expect, it } from "vitest";
import {
  checkDraftOutput,
  countClaimWarnings,
  type DraftOutput,
  normalizeForSearch,
} from "./draft-output.ts";

const FACTS = "件名: 長野県架空手数料条例の一部を改正する条例案";
const SOURCE_1 = "架空の手数料を、１件３００円から\n400円に改める。";

function level(overrides: Partial<DraftOutput["standard"]> = {}) {
  return {
    headline: "架空の手数料が上がります",
    summary: "県が、架空の手数料を変える条例案を出しました。",
    body: "## 何が変わるか\n\n手数料が400円になります。",
    claims: [
      {
        statement: "手数料が400円になります",
        sourceNumbers: [1],
        excerpt: "1件300円から 400円に改める",
      },
    ],
    gaps: ["いつから変わるかは、出典で確かめられなかった"],
    ...overrides,
  };
}

function output(
  standard = level(),
  detailed = level({ headline: "くわしい見出し" })
): DraftOutput {
  return { standard, detailed };
}

describe("checkDraftOutput", () => {
  it("形がそろっていれば、詳しさごとの下書きを返す", () => {
    const result = checkDraftOutput(output(), [FACTS, SOURCE_1]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.drafts.standard.headline).toBe("架空の手数料が上がります");
    expect(result.drafts.detailed.headline).toBe("くわしい見出し");
    // 全角の数字・改行の違いを無視して、抜き出しを出典の中に見つける。
    expect(result.drafts.standard.claims[0]).toEqual({
      statement: "手数料が400円になります",
      sourceNumbers: [1],
      excerpt: "1件300円から 400円に改める",
      excerptFound: true,
    });
    expect(result.drafts.standard.gaps).toHaveLength(1);
  });

  it("出典にない抜き出し・範囲の外の番号は、失敗にせずに印を付ける", () => {
    const result = checkDraftOutput(
      output(
        level({
          claims: [
            {
              statement: "対象は約1万人です",
              sourceNumbers: [1],
              excerpt: "対象はおよそ1万人",
            },
            {
              statement: "件名",
              sourceNumbers: [0, 0, 5],
              excerpt: "長野県架空手数料条例",
            },
            { statement: "番号がない", sourceNumbers: [9], excerpt: "x" },
          ],
        })
      ),
      [FACTS, SOURCE_1]
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const claims = result.drafts.standard.claims;
    expect(claims[0].excerptFound).toBe(false);
    expect(claims[1]).toMatchObject({ sourceNumbers: [0], excerptFound: true });
    expect(claims[2]).toMatchObject({ sourceNumbers: [], excerptFound: false });
    expect(countClaimWarnings(claims)).toEqual({
      excerptNotFound: 2,
      withoutSource: 1,
    });
  });

  it("番号の出典とは別の出典にある抜き出しは、見つからなかったとする", () => {
    const result = checkDraftOutput(
      output(
        level({
          claims: [
            {
              statement: "件名",
              sourceNumbers: [1],
              excerpt: "長野県架空手数料条例",
            },
          ],
        })
      ),
      [FACTS, SOURCE_1]
    );
    expect(result.ok && result.drafts.standard.claims[0].excerptFound).toBe(
      false
    );
  });

  it("形が違えば失敗にする（本文は問題の文に入れない）", () => {
    expect(checkDraftOutput({ standard: level() }, [FACTS])).toEqual({
      ok: false,
      problems: ["出力が決まった形になっていなかった"],
    });
    expect(checkDraftOutput("ただの文", [FACTS]).ok).toBe(false);
  });

  it("空の欄・長すぎる欄は失敗にする", () => {
    const result = checkDraftOutput(
      output(level({ headline: "  " }), level({ summary: "あ".repeat(401) })),
      [FACTS]
    );
    expect(result).toEqual({
      ok: false,
      problems: [
        "「ふつう」の見出しが空だった",
        "「くわしく」の要約が400文字を超えていた",
      ],
    });
  });
});

describe("normalizeForSearch", () => {
  it("全角・半角と空白の違いをそろえる", () => {
    expect(normalizeForSearch("１２３ 円\nＡ")).toBe("123円A");
  });
});
