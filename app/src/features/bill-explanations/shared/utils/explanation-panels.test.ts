import { describe, expect, it } from "vitest";
import {
  buildExplanationPanels,
  type ExplanationSourceVersion,
} from "./explanation-panels.ts";

const base: ExplanationSourceVersion = {
  level: "standard",
  headline: "見出し",
  summary: "要約。",
  body: "本文。",
  origin: "human",
  sources: [],
  firstPublishedAt: "2026-12-01T15:30:00Z",
  publishedAt: "2026-12-01T16:00:00Z",
};

describe("buildExplanationPanels", () => {
  it("解説がなければ null", () => {
    expect(buildExplanationPanels([])).toBeNull();
  });

  it("詳しさごとに分け、ないものは null にする", () => {
    const panels = buildExplanationPanels([base]);
    expect(panels?.detailed).toBeNull();
    expect(panels?.standard).toMatchObject({
      headline: "見出し",
      blocks: [
        { type: "paragraph", children: [{ type: "text", value: "本文。" }] },
      ],
    });
  });

  it("公開日と更新日は日本時間の日付。同じ日なら更新日は出さない", () => {
    // 2026-12-01T15:30Z は日本時間で12月2日。
    expect(buildExplanationPanels([base])?.standard).toMatchObject({
      publishedOn: "2026-12-02",
      updatedOn: null,
    });
    expect(
      buildExplanationPanels([{ ...base, publishedAt: "2026-12-09T01:00:00Z" }])
        ?.standard
    ).toMatchObject({ publishedOn: "2026-12-02", updatedOn: "2026-12-09" });
  });

  it("公開していない版（プレビュー）は、公開日も更新日もない", () => {
    expect(
      buildExplanationPanels([
        {
          ...base,
          level: "detailed",
          firstPublishedAt: null,
          publishedAt: null,
        },
      ])?.detailed
    ).toMatchObject({ publishedOn: null, updatedOn: null });
  });
});
