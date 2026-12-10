import { test } from "./support/fixtures.ts";
import { checkPublicPage, checkSkipLink } from "./support/page-checks.ts";
import { PUBLIC_PAGES } from "./support/public-pages.ts";

for (const publicPage of PUBLIC_PAGES) {
  test.describe(`公開ページ ${publicPage.path}`, () => {
    test("表示され、タイトル・h1・応答のヘッダーが正しい", async ({ page }) => {
      await checkPublicPage(page, publicPage);
    });

    test("最初の Tab で本文へスキップできる", async ({ page }) => {
      await page.goto(publicPage.path);
      await checkSkipLink(page);
    });
  });
}
