import { test as base, expect } from "@playwright/test";

type Options = {
  /**
   * テストの中で出てよいコンソールのエラー。
   * 誤ったパスワードでログインしたときの 401 のように、わざと起こすものに使う。
   */
  allowedConsoleErrors: RegExp[];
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
