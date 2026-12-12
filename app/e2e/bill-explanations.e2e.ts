import type { Page } from "@playwright/test";
import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 議案の解説。公開ページの「ふつう／くわしく」、管理画面で書いて公開する流れ、
// プレビューの URL、訂正の記録。
// 公開ページは初期データ（db/seed/sample-explanations.ts）、管理画面の流れは
// e2e/support/seed.ts の議案（第906〜908号）を使う。テストごとに別の議案を使う。

const BILL_WITH_BOTH = "/sessions/2026-11-regular/bills/governor-1";
const BILL_WITHOUT_DETAILED = "/sessions/2026-09-regular/bills/governor-14";

function panel(page: Page, level: "standard" | "detailed") {
  return page.locator(`[data-explanation-level="${level}"]`);
}

/** ヘッダーの「くわしく」のスイッチ。 */
function detailedSwitch(page: Page) {
  return page.getByRole("banner").getByRole("checkbox", { name: "くわしく" });
}

/** スイッチの文字（ラベル）を押して、切り替える。 */
async function toggleDetailed(page: Page) {
  await page.getByRole("banner").getByText("くわしく", { exact: true }).click();
}

async function openAdminBill(page: Page, title: string): Promise<string> {
  await page.goto("/admin/bills");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
  await waitForHydration(page);
  return page.url();
}

test("公開ページで、解説の「ふつう」と「くわしく」を切り替えられる", async ({
  page,
}) => {
  await page.goto(BILL_WITH_BOTH);
  await waitForHydration(page);
  const section = page.getByRole("region", { name: "解説" });
  await expect(section).toBeVisible();

  // はじめは「ふつう」（ヘッダーの「くわしく」のスイッチはオフ）。
  await expect(detailedSwitch(page)).toBeVisible();
  await expect(detailedSwitch(page)).not.toBeChecked();
  await expect(panel(page, "standard")).toBeVisible();
  await expect(panel(page, "detailed")).toBeHidden();
  await expect(panel(page, "standard")).toContainText("この解説の出典");
  await expect(panel(page, "standard")).toContainText(
    "AI が県・県議会の資料をもとに下書きし"
  );

  await toggleDetailed(page);
  await expect(detailedSwitch(page)).toBeChecked();
  await expect(panel(page, "detailed")).toBeVisible();
  await expect(panel(page, "standard")).toBeHidden();
  await expect(panel(page, "detailed").getByRole("table")).toBeVisible();

  // 選んだ状態でも、アクセシビリティの点検を通る。
  await checkAccessibility(page);

  // もう一度押すと「ふつう」に戻る。
  await toggleDetailed(page);
  await expect(panel(page, "standard")).toBeVisible();
  await expect(panel(page, "detailed")).toBeHidden();
});

test("解説のないページでは、ヘッダーに「くわしく」のスイッチを出さない", async ({
  page,
}) => {
  await page.goto("/glossary");
  await expect(page.getByRole("banner").getByRole("checkbox")).toHaveCount(0);
});

test.describe("画面の JavaScript が動かないとき", () => {
  test.use({ javaScriptEnabled: false });

  test("「ふつう」と「くわしく」を切り替えられる", async ({ page }) => {
    await page.goto(BILL_WITH_BOTH);
    await toggleDetailed(page);
    await expect(panel(page, "detailed")).toBeVisible();
    await expect(panel(page, "standard")).toBeHidden();
  });
});

test("「くわしく」がまだない解説は、そのことを出す", async ({ page }) => {
  await page.goto(BILL_WITHOUT_DETAILED);
  await waitForHydration(page);
  await toggleDetailed(page);
  await expect(panel(page, "detailed")).toHaveText(
    /「くわしく」の解説は、まだありません。/
  );
  // 訂正の記録も出る。
  await expect(page.getByRole("region", { name: "訂正" })).toContainText(
    "継続審査"
  );
});

test("管理画面で解説を書き、プレビューで確かめ、チェックして公開すると、公開ページに出る", async ({
  page,
  browser,
}) => {
  const title = "通しのテスト用の条例案（解説を書く）";
  const headline = "通しのテストで書いた解説の見出し";
  await signInAsAdmin(page);
  const billUrl = await openAdminBill(page, title);
  const publicLink = page.getByRole("link", { name: "公開ページを見る" });
  const publicPath = await publicLink.getAttribute("href");
  expect(publicPath).not.toBeNull();

  // プレビューの URL を作る。
  await page.getByRole("button", { name: "プレビューの URL を作る" }).click();
  await expect(page.getByRole("status")).toContainText(
    "プレビューの URL を作りました。"
  );
  const previewUrl = await page
    .locator('a[href*="/preview/bills/"]')
    .first()
    .getAttribute("href");
  expect(previewUrl).toMatch(/\/preview\/bills\/[A-Za-z0-9_-]{43}$/);

  // 「ふつう」を書いて保存する。
  await page.getByRole("link", { name: /書く.*ふつう/ }).click();
  await expect(page).toHaveURL(/\/explanations\/standard$/);
  await waitForHydration(page);
  await page.getByLabel("見出し").fill(headline);
  await page.getByLabel("要約").fill("通しのテストの要約です。");
  await page
    .getByLabel("本文（Markdown）")
    .fill(
      "## 何が変わるか\n\n通しのテストの本文です。<script>window.__xss = 1</script> [押す](javascript:alert(1))"
    );
  await page.getByLabel("どう作ったか").selectOption("ai_draft");
  await page
    .getByLabel("出典1の資料の名前", { exact: true })
    .fill("通しのテスト用の資料");
  await page
    .getByLabel("出典1の出した者", { exact: true })
    .fill("長野県議会事務局");
  await page
    .getByLabel("出典1の資料の URL（PDF なら PDF）", { exact: true })
    .fill("https://example.com/e2e/source.pdf");
  await page
    .getByLabel("出典1の確かめた日", { exact: true })
    .fill("2020-08-18");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByRole("status")).toContainText("解説を保存しました。");

  // 保存しただけでは、公開ページに出ない。
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(publicPath as string);
  await expect(visitorPage.getByRole("heading", { level: 1 })).toHaveText(
    title
  );
  await expect(visitorPage.getByText(headline)).toHaveCount(0);

  // プレビューは、ログインしていない人も URL で見られる。書いた HTML は文字のまま出る。
  const response = await visitorPage.goto(previewUrl as string);
  expect(response?.status()).toBe(200);
  expect(await response?.headerValue("cache-control")).toContain("no-store");
  expect(await response?.headerValue("x-robots-tag")).toContain("noindex");
  await expect(
    visitorPage.getByRole("heading", { level: 3, name: headline })
  ).toBeVisible();
  await expect(panel(visitorPage, "standard")).toContainText(
    "<script>window.__xss = 1</script>"
  );
  await expect(
    panel(visitorPage, "standard").getByRole("link", { name: "押す" })
  ).toHaveCount(0);
  expect(
    await visitorPage.evaluate(
      () => (window as unknown as { __xss?: number }).__xss
    )
  ).toBeUndefined();
  await waitForHydration(visitorPage);
  await checkAccessibility(visitorPage);

  // すべての項目にチェックするまで、公開のボタンは押せない。
  const publishButton = page.getByRole("button", {
    name: "「ふつう」を公開する",
  });
  await expect(publishButton).toBeDisabled();
  const checkboxes = page.getByRole("checkbox");
  const total = await checkboxes.count();
  expect(total).toBe(11);
  for (let index = 0; index < total - 1; index += 1) {
    await checkboxes.nth(index).check();
  }
  await expect(publishButton).toBeDisabled();
  await checkboxes.nth(total - 1).check();
  await expect(publishButton).toBeEnabled();
  await publishButton.click();
  await expect(page.getByRole("status")).toContainText("解説を公開しました。");

  // 公開ページに出る。
  await visitorPage.goto(publicPath as string);
  await expect(
    visitorPage.getByRole("heading", { level: 3, name: headline })
  ).toBeVisible();
  await expect(panel(visitorPage, "standard")).toContainText(
    "通しのテスト用の資料"
  );
  await visitor.close();

  // 議案の画面の公開の履歴に残る。
  await page.goto(billUrl);
  await expect(
    page.getByRole("listitem").filter({ hasText: "「ふつう」公開" })
  ).toContainText("ローカル管理者");

  // 操作の記録に、どの議案のどの段階かだけが残る（本文や見出しは残さない）。
  await page.goto("/admin/audit-logs?target=bill");
  const entries = page.getByRole("listitem").filter({ hasText: title });
  await expect(
    entries
      .filter({ hasText: "解説を公開" })
      .filter({ hasText: "解説（ふつう）" })
  ).toHaveCount(1);
  await expect(
    entries.filter({ hasText: "プレビューの URL を作成" })
  ).toHaveCount(1);
  await expect(page.getByText(headline)).toHaveCount(0);
});

test("プレビューの URL を作り直すと、前の URL では見られない", async ({
  page,
  browser,
}) => {
  await signInAsAdmin(page);
  await openAdminBill(page, "通しのテスト用の条例案（プレビュー）");
  await page.getByRole("button", { name: "プレビューの URL を作る" }).click();
  await expect(page.getByRole("status")).toContainText(
    "プレビューの URL を作りました。"
  );
  const previewLink = page.locator('a[href*="/preview/bills/"]').first();
  const firstUrl = await previewLink.getAttribute("href");

  await page.getByRole("button", { name: "URL を作り直す" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "作り直す" })
    .click();
  await expect(previewLink).not.toHaveAttribute("href", firstUrl as string);
  const secondUrl = await previewLink.getAttribute("href");

  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  // 下書きの議案も、プレビューなら見られる。
  expect((await visitorPage.request.get(secondUrl as string)).status()).toBe(
    200
  );
  expect((await visitorPage.request.get(firstUrl as string)).status()).toBe(
    404
  );
  await visitor.close();

  // 操作の記録に残る。URL の鍵は残さない。
  await page.goto("/admin/audit-logs?target=bill");
  const entries = page
    .getByRole("listitem")
    .filter({ hasText: "通しのテスト用の条例案（プレビュー）" });
  await expect(
    entries.filter({ hasText: "プレビューの URL を作り直し" })
  ).toHaveCount(1);
  const content = await page.content();
  for (const url of [firstUrl, secondUrl]) {
    expect(content).not.toContain((url as string).split("/").at(-1));
  }
});

test("訂正の記録を足すと、議案のページと訂正の履歴のページに出る", async ({
  page,
}) => {
  const summary = "通しのテストで、上程日を直しました。";
  await signInAsAdmin(page);
  await openAdminBill(page, "通しのテスト用の条例案（訂正）");
  const publicPath = await page
    .getByRole("link", { name: "公開ページを見る" })
    .getAttribute("href");

  await page.getByLabel("直した内容（どこを、どう直したか）").fill(summary);
  await page.getByLabel("直した理由").fill("資料で確かめたため。");
  await page.getByRole("button", { name: "訂正の記録を足す" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "足す" }).click();
  await expect(page.getByRole("status")).toContainText(
    "訂正の記録を足しました。"
  );

  await page.goto(publicPath as string);
  await expect(page.getByRole("region", { name: "訂正" })).toContainText(
    summary
  );
  await page.goto("/corrections");
  await expect(page.getByText(summary)).toBeVisible();

  // 操作の記録には、どの議案に足したかだけが残る。
  await page.goto("/admin/audit-logs?target=bill");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "通しのテスト用の条例案（訂正）" })
      .filter({ hasText: "訂正の記録を追加" })
  ).toHaveCount(1);
  await expect(page.getByText(summary)).toHaveCount(0);
});
