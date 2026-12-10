import { LOCAL_ADMIN } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";
import { PUBLIC_PAGES } from "./support/public-pages.ts";

// 公開ページとログイン画面を、axe で WCAG 2.1 の A・AA について点検する。
// PC とスマホの幅の両方で走る（playwright.config.ts の projects）。

for (const { path } of PUBLIC_PAGES) {
  test(`アクセシビリティ: ${path}`, async ({ page }) => {
    await page.goto(path);
    await waitForHydration(page);
    await checkAccessibility(page);
  });
}

test("アクセシビリティ: 議案のページの「誤りを知らせる」（開いて、入力の誤りを出したあと）", async ({
  page,
}) => {
  await page.goto("/sessions/2026-11-regular/bills/governor-1");
  await waitForHydration(page);
  await page.getByText("報告のフォームを開く").click();
  await page.getByRole("button", { name: "送る" }).click();
  await expect(page.getByRole("alert")).toHaveText("入力を確かめてください。");
  await checkAccessibility(page);
});

test("アクセシビリティ: /admin/login", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("button", { name: "ログイン" })).toBeEnabled();
  await checkAccessibility(page);
});

test.describe(() => {
  test.use({ allowedConsoleErrors: [/401/] });

  test("アクセシビリティ: /admin/login（エラーを出したあと）", async ({
    page,
  }) => {
    await page.goto("/admin/login");
    await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
    await page.getByLabel("パスワード").fill("wrong-password-for-e2e");
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      /ログインできませんでした/
    );
    await checkAccessibility(page);
  });
});
