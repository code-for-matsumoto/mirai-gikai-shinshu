import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 疎通確認の記録（smoke-check）は仮の機能。公開ページ（トップ）からは外し、
// 管理画面にだけ残っている。管理画面で議案を公開できるようになって
// smoke-check を消すときに、このテストを「議案を公開すると公開ページに出る」
// テストに置き換える。
test("管理画面で記録を足すと、管理画面の一覧に出る", async ({ page }) => {
  const note = `通しのテスト ${Date.now()}-${test.info().workerIndex}`;

  await signInAsAdmin(page);
  await page.goto("/admin/smoke-check");
  await waitForHydration(page);
  const noteInput = page.getByRole("textbox", { name: "記録の内容" });
  await noteInput.fill(note);
  await page.getByRole("button", { name: "追加", exact: true }).click();

  await expect(
    page.getByRole("listitem").filter({ hasText: note })
  ).toBeVisible();
});
