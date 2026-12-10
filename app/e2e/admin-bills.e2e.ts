import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 管理画面で、議案を公開する・変更の候補を反映する。
// 使う会期・議案・候補は e2e/support/seed.ts が入れる（県議会サイトには取りに行かない）。
// テストごとに別の議案を使うので、並べて動かしてよい。

test("下書きの議案を公開すると、管理画面で「公開」になる", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await waitForHydration(page);

  const title = "通しのテスト用の条例案（下書き）";
  await page.getByRole("checkbox", { name: `第901号 ${title}を選ぶ` }).check();
  await page.getByRole("button", { name: "選んだ議案を公開" }).click();

  await expect(page.getByRole("status")).toHaveText(
    /1件の議案を公開しました。/
  );
  // 下書きの絞り込みは残るので、公開した議案は一覧から消える。
  await expect(page).toHaveURL(/status=draft/);
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  // 議案の画面でも「公開」になっている。
  await page.goto("/admin/bills?status=published");
  await page.getByRole("link", { name: title }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: new RegExp(title) })
  ).toBeVisible();
  await expect(page.getByText("公開の状態:")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "非公開（下書き）に戻す" })
  ).toBeVisible();
});

test("会期の変更の候補をまとめて反映すると、古い候補だけが残る", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/changes");
  await waitForHydration(page);

  const group = page.getByRole("region", { name: /令和2年8月臨時会/ });
  await group
    .getByRole("button", { name: "この会期の候補を全部反映（4件）" })
    .click();

  const notice = page.getByRole("status");
  await expect(notice).toContainText("3件の変更を反映しました。");
  await expect(notice).toContainText("1件は、議案のいまの値が候補の");

  // 「変更前」が議案のいまの値と違う候補は、反映されずに残る。
  await expect(group).toContainText("判断待ち 1件");
  await expect(group).toContainText("通しのテスト用の条例案（候補が古い）");
  await expect(group).not.toContainText("通しのテスト用の条例案（候補あり1）");

  // 反映した議案には、議決の結果が入っている。
  await page.goto("/admin/bills?status=published");
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "通しのテスト用の条例案（候補あり1）" });
  await expect(row).toContainText("令和2年8月20日");
});
