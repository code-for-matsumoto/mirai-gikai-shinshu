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
  "/admin/petitions",
  "/admin/question-notices",
  "/admin/sessions",
  "/admin/budgets",
  "/admin/imports",
  "/admin/error-reports",
  "/admin/error-reports?status=all",
  "/admin/ai-drafts",
  "/admin/ai-drafts/batch",
  "/admin/chats",
  "/admin/interviews",
  "/admin/roster",
  "/admin/users",
  "/admin/account",
  "/admin/audit-logs",
];

for (const path of ADMIN_PAGES) {
  test(`アクセシビリティ: ${path}`, async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto(path);
    await waitForHydration(page);
    await checkAccessibility(page);
  });
}

test("アクセシビリティ: 誤りの報告の1件の画面", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/error-reports?status=all");
  // db/seed/sample-error-reports.ts の見本（HTML らしい文字を含む報告）。
  await page
    .getByRole("listitem")
    .filter({ hasText: "のような文字も、そのまま文字として出ます" })
    .getByRole("link", { name: /報告 #\d+/ })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "誤りの報告 #"
  );
  await waitForHydration(page);
  // HTML として読ませず、文字のまま出している。
  await expect(
    page.getByText('<a href="https://example.com">リンク</a>')
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "リンク", exact: true })
  ).toHaveCount(0);
  await checkAccessibility(page);
});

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

test("アクセシビリティ: 請願・陳情の編集の画面", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/petitions");
  await page
    .getByRole("link", { name: "通しのテスト用の陳情（点検）" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "通しのテスト用の陳情（点検）"
  );
  await waitForHydration(page);
  await expect(
    page.getByRole("checkbox", { name: /私人の名前・住所・連絡先/ })
  ).toBeVisible();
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

test("アクセシビリティ: AI の下書きのある、解説の編集の画面", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await page
    .getByRole("link", { name: "通しのテスト用の条例案（AI の下書き）" })
    .click();
  await waitForHydration(page);
  // e2e/support/seed.ts が、この議案に AI の下書きを入れてある（「くわしく」はまだ取り込まない）。
  await page.getByRole("link", { name: /書く.*くわしく/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "解説「くわしく」"
  );
  await waitForHydration(page);
  await expect(page.getByText("AI の下書きの見出し（くわしく）")).toBeVisible();
  await checkAccessibility(page);
});

test("アクセシビリティ: 当初予算の編集の画面（公開している予算）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/budgets");
  // db/seed/sample-budgets.ts の見本（数字は架空のもの。公開している）。
  await page.getByRole("link", { name: "令和8年度", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "令和8年度の当初予算"
  );
  await waitForHydration(page);
  await expect(
    page.getByRole("group", { name: "公開ページに出す前に確かめる項目" })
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

test("アクセシビリティ: 下書きの議案の編集の画面（確かめる項目つき）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await page
    .getByRole("link", { name: "通しのテスト用の条例案（印なしで送る）" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "印なしで送る"
  );
  await waitForHydration(page);
  await expect(
    page.getByRole("group", { name: "公開の前に確かめる項目" })
  ).toBeVisible();
  await checkAccessibility(page);
});

test("アクセシビリティ: 確認の画面（議案を公開する、確かめる項目つき）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await waitForHydration(page);
  // 公開はしない（確認の画面を開いて、やめる）。
  await page.getByRole("checkbox", { name: /第910号 .*を選ぶ/ }).check();
  await page.getByRole("button", { name: "選んだ議案を公開" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "やめる" })).toBeFocused();
  await checkAccessibility(page);
  await dialog.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toHaveCount(0);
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

test("アクセシビリティ: AI インタビューの画面（設定と回答の一覧）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/interviews");
  // db/seed/sample-interviews.ts の、開いているインタビュー。
  await page.getByRole("link", { name: /令和8年11月定例会 第1号/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "AI インタビュー"
  );
  await page.getByRole("link", { name: "すべて" }).click();
  await expect(
    page.getByRole("link", { name: /回答 #\d+/ }).first()
  ).toBeVisible();
  await waitForHydration(page);
  await checkAccessibility(page);
});
