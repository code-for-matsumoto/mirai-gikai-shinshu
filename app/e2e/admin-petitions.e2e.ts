import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 管理画面で請願・陳情を公開し、公開ページに出るまでの流れ。
// 公開は、公開の前に確かめる項目（請願・陳情を公開するときの 1・3・5・6）の
// すべてにチェックしないとできない（docs/shinshu/publish-checklist.md）。
// 使う会期（令和2年8月臨時会）と請願・陳情は e2e/support/seed.ts が入れる。

/** 確かめる項目（1・3・5・6）の文。チェックボックスの名前に入っている。 */
const PETITION_CHECKLIST = [
  /議案の番号・件名・会期・結果が、県議会のページと合っている/,
  /審議中か結果が出たかに合った書き方になっている/,
  /出典のリンクを開いて、目当ての資料が出ることを確かめた/,
  /請願者などの私人の名前・住所・連絡先が入っていない/,
];

const SESSION_PATH = "/sessions/2020-08-extraordinary";

test("下書きの陳情を、確かめる項目にチェックして公開すると、公開ページに出る", async ({
  page,
}) => {
  const title = "通しのテスト用の陳情（下書き）";
  const publicPath = `${SESSION_PATH}/petitions/chin-991`;

  // 公開する前は、公開ページは 404。
  const before = await page.request.get(publicPath);
  expect(before.status()).toBe(404);

  await signInAsAdmin(page);
  await page.goto("/admin/petitions?status=draft");
  await waitForHydration(page);
  await page
    .getByRole("checkbox", { name: `陳第991号 ${title}を選ぶ` })
    .check();
  await page.getByRole("button", { name: "選んだものを公開" }).click();

  const dialog = page.getByRole("dialog", {
    name: "選んだ1件の請願・陳情を公開しますか",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("checkbox")).toHaveCount(4);
  const confirm = dialog.getByRole("button", { name: "公開する" });
  for (const name of PETITION_CHECKLIST) {
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("checkbox", { name }).check();
  }
  await confirm.click();

  await expect(page.getByRole("status")).toHaveText(
    /1件の請願・陳情を公開しました。/
  );
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  // 操作の記録に、どの請願・陳情を公開したかが残る。
  await page.goto("/admin/audit-logs?target=petition");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: `陳第991号 ${title}` })
      .filter({ hasText: "請願・陳情を公開" })
  ).toHaveCount(1);

  // 会期のページ → 請願・陳情の一覧 → 1件のページ、と辿れる。
  await page.goto(SESSION_PATH);
  await page.getByRole("link", { name: /請願・陳情の一覧を見る/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "令和2年8月臨時会の請願・陳情"
  );
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(new RegExp(`${publicPath}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("審査中").first()).toBeVisible();
  await expect(
    page.getByText(/請願・陳情を出した人の名前と住所は/)
  ).toBeVisible();
});

test("公開済みの陳情の変更の候補を反映すると、公開ページの審査の結果が変わる", async ({
  page,
}) => {
  const title = "通しのテスト用の陳情（候補あり）";
  await signInAsAdmin(page);
  await page.goto("/admin/petitions");
  await waitForHydration(page);

  const candidates = page.getByRole("region", {
    name: /県議会サイトの内容が変わった請願・陳情/,
  });
  const item = candidates.getByRole("listitem").filter({ hasText: title });
  await expect(item).toContainText("審査中");
  await expect(item).toContainText("採択");
  await item.getByRole("button", { name: "反映する" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /1件の変更を反映しました。/
  );

  await page.goto(`${SESSION_PATH}/petitions/chin-992`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(
    page.getByText("令和2年8月20日に、議会が採択しました。")
  ).toBeVisible();
});
