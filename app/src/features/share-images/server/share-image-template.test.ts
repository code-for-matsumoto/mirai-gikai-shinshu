import { describe, expect, it } from "vitest";
import { SITE_NAME } from "#src/lib/site.ts";
import { fitShareImageTitle } from "../shared/utils/fit-share-image-title.ts";
import { shareImageTemplate } from "./share-image-template.ts";

async function render(card: { eyebrow: string; title: string }) {
  return String(await shareImageTemplate(card));
}

describe("shareImageTemplate", () => {
  it("サイト名・上の行・件名の行を入れる", async () => {
    const title =
      "長野県の事務処理の特例に関する条例の一部を改正する条例案及び長野県手数料徴収条例の一部を改正する条例案について";
    const markup = await render({
      eyebrow: "令和8年11月定例会 第1号",
      title,
    });
    expect(markup).toContain(SITE_NAME);
    expect(markup).toContain("令和8年11月定例会 第1号");
    const fitted = fitShareImageTitle(title);
    for (const line of fitted.lines) {
      expect(markup).toContain(`>${line}</div>`);
    }
    expect(markup).toContain(`font-size: ${fitted.fontSize}px`);
  });

  it("件名と上の行は、HTML としてではなく文字として入れる", async () => {
    const markup = await render({
      eyebrow: "<i>会期</i>",
      title: '<img src="https://example.com/x.png">条例案',
    });
    expect(markup).not.toContain("<img");
    expect(markup).not.toContain("<i>");
    expect(markup).toContain("&lt;img");
  });
});
