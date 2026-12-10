import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 管理画面で、取り込んだ名簿の下書きを確かめて公開すると、公開ページに出る。
// 下書きは e2e/support/seed.ts が入れる（公開している架空の名簿に、新見 四郎を足した版）。
// 県議会サイトには取りに行かない。

test("名簿の下書きを公開すると、公開ページに新しい議員が出る", async ({
  page,
}) => {
  // 公開する前は、公開ページに出ない。
  await page.goto("/members");
  await expect(page.getByRole("link", { name: "見本 太郎" })).toBeVisible();
  await expect(page.getByRole("link", { name: "新見 四郎" })).toHaveCount(0);
  const before = await page.request.get("/members/niimi-shirou");
  expect(before.status()).toBe(404);

  await signInAsAdmin(page);
  await page.goto("/admin/roster");
  await waitForHydration(page);

  // いま公開している版との違いが出ている。
  const draft = page.getByRole("region", { name: /下書き/ });
  await expect(draft).toContainText("名簿に加わった議員");
  await expect(draft).toContainText("新見 四郎（長野市・上水内郡）");
  await expect(draft).toContainText("例示クラブ: 2人 → 3人");
  await checkAccessibility(page);

  await draft.getByRole("button", { name: "この名簿を公開する" }).click();
  await expect(page.getByRole("status")).toContainText("名簿を公開しました。");
  await expect(page.getByRole("region", { name: /下書き/ })).toHaveCount(0);

  // 公開ページに出る。
  await page.goto("/members");
  await page.getByRole("link", { name: "新見 四郎" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "新見 四郎" })
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText("例示クラブ");

  // 操作の記録に残る。
  await page.goto("/admin/audit-logs?target=roster");
  await expect(
    page.getByRole("listitem").filter({ hasText: "名簿の版を公開" })
  ).toHaveCount(1);
});
