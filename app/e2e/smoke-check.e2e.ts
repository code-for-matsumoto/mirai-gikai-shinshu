import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";

// 疎通確認の記録（smoke-check）は仮の機能。議案のページができて
// smoke-check を消すときに、このテストも、議案を公開して公開ページに
// 出ることを確かめるテストに置き換える。
test("管理画面で記録を足すと、公開ページに出る", async ({ page, browser }) => {
  const note = `通しのテスト ${Date.now()}-${test.info().workerIndex}`;

  await signInAsAdmin(page);
  const noteInput = page.getByRole("textbox", { name: "記録の内容" });
  await noteInput.fill(note);
  await page.getByRole("button", { name: "追加", exact: true }).click();

  // 管理画面の一覧に出る。
  await expect(
    page.getByRole("listitem").filter({ hasText: note })
  ).toBeVisible();

  // ログインしていない人が見る公開ページにも出る。
  const visitor = await browser.newPage();
  try {
    await visitor.goto("/");
    await expect(
      visitor.getByRole("listitem").filter({ hasText: note })
    ).toContainText("管理画面");
  } finally {
    await visitor.close();
  }
});
