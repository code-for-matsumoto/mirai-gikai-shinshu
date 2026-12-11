import { test as base, expect } from "@playwright/test";
import { FONT_PENDING_CLASS } from "#src/lib/font-loading.ts";

type Options = {
  /**
   * テストの中で出てよいコンソールのエラー。
   * 誤ったパスワードでログインしたときの 401 のように、わざと起こすものに使う。
   */
  allowedConsoleErrors: RegExp[];
  /** page.goto() のあと、Web フォントが届いてページが出るまで待つか。既定は待つ。 */
  waitForFonts: boolean;
};

type Fixtures = {
  /** ページで起きた JavaScript のエラーと console.error。テストの終わりに、空であることを確かめる。 */
  consoleErrors: string[];
};

/**
 * 通しのテストの `test`。すべてのテストで、ページの JavaScript のエラーと
 * console.error を集め、出ていたら失敗にする。
 * ハイドレーションの食い違い（サーバーとブラウザで描いた中身が違う）も、
 * React が console.error に出すので、ここで見つかる。
 */
export const test = base.extend<Options & Fixtures>({
  allowedConsoleErrors: [[], { option: true }],
  // ページは、Web フォントが届くまで <body> を隠す（src/lib/font-loading.ts）。
  // 隠れている間は Tab でフォーカスが移らないので、page.goto() のあとは、
  // 出るまで待ってから先へ進む。待たずに確かめたいテストは、
  // `waitForFonts: false` にする。
  waitForFonts: [true, { option: true }],
  page: async ({ page, waitForFonts }, use) => {
    if (waitForFonts) {
      const goto = page.goto.bind(page);
      page.goto = async (url, options) => {
        const response = await goto(url, options);
        await expect(page.locator(`html.${FONT_PENDING_CLASS}`)).toHaveCount(0);
        return response;
      };
    }
    await use(page);
  },
  consoleErrors: [
    async ({ page, allowedConsoleErrors }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => {
        errors.push(`pageerror: ${error.message}`);
      });
      page.on("console", (message) => {
        if (message.type() !== "error") {
          return;
        }
        const text = message.text();
        if (allowedConsoleErrors.some((pattern) => pattern.test(text))) {
          return;
        }
        errors.push(`console.error: ${text}`);
      });
      await use(errors);
      expect(errors, "ページで JavaScript のエラーが出ていない").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
