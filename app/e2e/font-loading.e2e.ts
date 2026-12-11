import { FONT_PENDING_CLASS } from "#src/lib/font-loading.ts";
import { expect, test } from "./support/fixtures.ts";

// Web フォント（Noto Sans JP）が届くまで、ページを出さずに待つ（src/lib/font-loading.ts）。

const FONT_FILES = "**/*.woff2";
const pending = `html.${FONT_PENDING_CLASS}`;

test.describe("フォントを待つ", () => {
  // 隠れている間のようすを見るので、page.goto() のあとの待ちを外す。
  test.use({ waitForFonts: false });

  test("フォントが届くまでページを隠し、届いたら Noto Sans JP で出す", async ({
    page,
  }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(FONT_FILES, async (route) => {
      await held;
      await route.continue();
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(pending)).toHaveCount(1);
    await expect(page.locator("body")).toBeHidden();
    // 止めているのは、ページに出てくる文字の分のフォントだけ。
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();

    release();
    await expect(page.locator(pending)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // 出たときには、見出しの文字のフォントがそろっている。
    const ready = await page.evaluate(() => {
      const text = document.querySelector("h1")?.textContent ?? "";
      return document.fonts.check('1em "Noto Sans JP Variable"', text);
    });
    expect(ready).toBe(true);
  });

  test("フォントが届かなくても、2秒ほどでページを出す", async ({ page }) => {
    // 最後まで応答しない。
    await page.route(FONT_FILES, () => new Promise(() => {}));

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(pending)).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 4000,
    });
    await expect(page.locator(pending)).toHaveCount(0);
  });

  test.describe("フォントを取り損ねたとき", () => {
    // わざと取り損ねさせるので、そのエラーは許す。
    test.use({
      allowedConsoleErrors: [/Failed to load resource: net::ERR_FAILED/],
    });

    test("待たずにページを出す", async ({ page }) => {
      await page.route(FONT_FILES, (route) => route.abort());

      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
        timeout: 1500,
      });
    });
  });

  test.describe("画面の JavaScript が動かないとき", () => {
    test.use({ javaScriptEnabled: false });

    test("フォントを待たずに、すぐにページを出す", async ({ page }) => {
      await page.route(FONT_FILES, () => new Promise(() => {}));

      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator(pending)).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  });
});
