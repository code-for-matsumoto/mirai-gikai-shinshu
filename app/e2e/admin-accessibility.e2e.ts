import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 管理画面の主な画面を、axe で WCAG 2.1 の A・AA について点検する。
// PC とスマホの幅の両方で走る（playwright.config.ts の projects）。
// 画面を見るだけで、データは変えない。

const ADMIN_PAGES = [
  "/admin",
  "/admin/changes",
  "/admin/bills",
  "/admin/sessions",
  "/admin/imports",
  "/admin/roster",
];

for (const path of ADMIN_PAGES) {
  test(`アクセシビリティ: ${path}`, async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto(path);
    await waitForHydration(page);
    await checkAccessibility(page);
  });
}

test("アクセシビリティ: 議案の編集の画面", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills");
  await page
    .getByRole("link", { name: "通しのテスト用の条例案（候補が古い）" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "候補が古い"
  );
  await waitForHydration(page);
  await checkAccessibility(page);
});

test("アクセシビリティ: 解説の編集の画面", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills");
  await page
    .getByRole("link", { name: "通しのテスト用の条例案（候補が古い）" })
    .click();
  await waitForHydration(page);
  // e2e/support/seed.ts が、この議案に下書きの解説（ふつう）を入れてある。
  await page.getByRole("link", { name: /直す・公開する.*ふつう/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "解説「ふつう」"
  );
  await waitForHydration(page);
  await expect(
    page.getByRole("checkbox", { name: /議案の番号・件名・会期・結果/ })
  ).toBeVisible();
  await checkAccessibility(page);
});

test("アクセシビリティ: 会期の編集の画面", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/sessions");
  await page.getByRole("link", { name: /令和2年8月臨時会/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "令和2年8月臨時会"
  );
  await waitForHydration(page);
  await checkAccessibility(page);
});

test("アクセシビリティ: 確認の画面（反映しない）", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/changes");
  await waitForHydration(page);
  await page.getByRole("button", { name: /^反映しない.*第905号/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // 最初のフォーカスは「やめる」にある（Enter の押しまちがいで実行しないため）。
  await expect(dialog.getByRole("button", { name: "やめる" })).toBeFocused();
  await checkAccessibility(page);
  await dialog.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toHaveCount(0);
});
