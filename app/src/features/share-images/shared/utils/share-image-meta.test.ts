import { describe, expect, it } from "vitest";
import {
  billShareImagePath,
  sessionShareImagePath,
  shareImageAlt,
  shareImageMeta,
  themeShareImagePath,
} from "./share-image-meta.ts";

const CARD = {
  eyebrow: "令和8年11月定例会 第1号",
  title: "令和８年度長野県一般会計補正予算（第３号）案",
};

describe("画像の URL", () => {
  it("ページと同じ slug だけで作る", () => {
    expect(sessionShareImagePath("2026-11-regular")).toBe(
      "/og/sessions/2026-11-regular"
    );
    expect(billShareImagePath("2026-11-regular", "governor-1")).toBe(
      "/og/sessions/2026-11-regular/bills/governor-1"
    );
    expect(themeShareImagePath("health-welfare")).toBe(
      "/og/themes/health-welfare"
    );
  });
});

describe("shareImageMeta", () => {
  it("og:image と大きさ・代わりの文・大きい画像のカードを付ける", () => {
    const meta = shareImageMeta("/og/sessions/2026-11-regular", CARD);
    expect(meta).toEqual([
      { property: "og:image", content: "/og/sessions/2026-11-regular" },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content:
          "令和8年11月定例会 第1号「令和８年度長野県一般会計補正予算（第３号）案」",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ]);
  });

  it("代わりの文には、画像で省略した件名も全部入れる", () => {
    const title = "県".repeat(300);
    expect(shareImageAlt({ eyebrow: "第1号", title })).toContain(title);
  });
});
