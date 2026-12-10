import { signInAsAdmin } from "./support/admin.ts";
import type { Locator } from "@playwright/test";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 管理画面で、議案を公開する・変更の候補を反映する。
// 議案の公開は、公開の前に確かめる項目（基本情報だけを公開するときの 1・3・5）の
// すべてにチェックしないとできない（docs/shinshu/publish-checklist.md）。
// 使う会期・議案・候補は e2e/support/seed.ts が入れる（県議会サイトには取りに行かない）。
// テストごとに別の議案を使うので、並べて動かしてよい。

/** 確かめる項目（1・3・5）の文。チェックボックスの名前に入っている。 */
const BILL_CHECKLIST = [
  /議案の番号・件名・会期・結果が、県議会のページと合っている/,
  /審議中か結果が出たかに合った書き方になっている/,
  /出典のリンクを開いて、目当ての資料が出ることを確かめた/,
];

/** 確かめる項目を1つずつチェックする。最後の1つまで、ボタンは押せない。 */
async function checkAllItems(scope: Locator, button: Locator): Promise<void> {
  for (const name of BILL_CHECKLIST) {
    await expect(button).toBeDisabled();
    await scope.getByRole("checkbox", { name }).check();
  }
  await expect(button).toBeEnabled();
}

test("下書きの議案を選び、確認の画面で確かめる項目にチェックして公開すると、管理画面で「公開」になる", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await waitForHydration(page);

  const title = "通しのテスト用の条例案（下書き）";
  await page.getByRole("checkbox", { name: `第901号 ${title}を選ぶ` }).check();
  await page.getByRole("button", { name: "選んだ議案を公開" }).click();

  const dialog = page.getByRole("dialog", {
    name: "選んだ1件の議案を公開しますか",
  });
  await expect(dialog).toBeVisible();
  // 項目は基本情報だけを公開するときの3つ（解説の項目は出さない）。
  await expect(dialog.getByRole("checkbox")).toHaveCount(3);
  const confirm = dialog.getByRole("button", { name: "公開する" });
  await checkAllItems(dialog, confirm);
  await confirm.click();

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

test("確認の画面でチェックせずにやめると、公開しない", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await waitForHydration(page);

  const title = "通しのテスト用の条例案（印なしで送る）";
  await page.getByRole("checkbox", { name: `第910号 ${title}を選ぶ` }).check();
  await page.getByRole("button", { name: "選んだ議案を公開" }).click();
  const dialog = page.getByRole("dialog");
  // 2つだけチェックしても、公開のボタンは押せない。
  await dialog.getByRole("checkbox", { name: BILL_CHECKLIST[0] }).check();
  await dialog.getByRole("checkbox", { name: BILL_CHECKLIST[1] }).check();
  await expect(dialog.getByRole("button", { name: "公開する" })).toBeDisabled();
  await dialog.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toHaveCount(0);

  // 開き直すと、チェックは外れている（保存しない）。
  await page.getByRole("button", { name: "選んだ議案を公開" }).click();
  await expect(
    page.getByRole("dialog").getByRole("checkbox", { checked: true })
  ).toHaveCount(0);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "やめる" })
    .click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("確かめる項目の印を送らずに公開の操作を送っても、公開しない", async ({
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
  const billUrl = new URL(page.url());

  // 画面の JavaScript を通さず、印のない（足りない）フォームを送る
  // （古い画面や、JavaScript が動かないとき）。入力の誤りとして、画面に戻る。
  const incomplete = "公開の前に確かめる項目の、すべてにチェックしてください";
  const single = await page.request.post(`${billUrl.pathname}?publish`, {
    form: {},
    headers: { origin: billUrl.origin },
    maxRedirects: 0,
  });
  expect(single.headers().location).toBeUndefined();
  expect(await single.text()).toContain(incomplete);
  const bulk = await page.request.post("/admin/bills?publish", {
    form: {
      op: "selected",
      "ids[]": billUrl.pathname.split("/").at(-1) ?? "",
      "checklist[]": "1",
    },
    headers: { origin: billUrl.origin },
    maxRedirects: 0,
  });
  expect(bulk.headers().location).toBeUndefined();
  expect(await bulk.text()).toContain(incomplete);

  await page.reload();
  await expect(page.getByText("公開の状態:")).toBeVisible();
  await expect(page.getByRole("button", { name: "公開する" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "非公開（下書き）に戻す" })
  ).toHaveCount(0);
});

test("議案の画面で、確かめる項目のすべてにチェックすると公開できる", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  const title = "通しのテスト用の条例案（確かめて公開）";
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
  await waitForHydration(page);

  const checklist = page.getByRole("group", { name: "公開の前に確かめる項目" });
  await expect(checklist.getByRole("checkbox")).toHaveCount(3);
  const publish = page.getByRole("button", { name: "公開する", exact: true });
  await checkAllItems(checklist, publish);
  await publish.click();

  await expect(page.getByRole("status")).toHaveText(
    /1件の議案を公開しました。/
  );
  await expect(
    page.getByRole("button", { name: "非公開（下書き）に戻す" })
  ).toBeVisible();
});

test("会期の下書きを全部公開するときも、確認の画面で確かめる項目にチェックする", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills");
  await page.getByLabel("会期").selectOption({ label: "令和2年10月臨時会" });
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/session=\d+/);
  await waitForHydration(page);

  await page
    .getByRole("button", { name: "この会期の下書きを全部公開（2件）" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "令和2年10月臨時会の下書き2件を公開しますか",
  });
  const confirm = dialog.getByRole("button", { name: "全部公開する" });
  await checkAllItems(dialog, confirm);
  await confirm.click();

  await expect(page.getByRole("status")).toHaveText(
    /2件の議案を公開しました。/
  );
  await expect(
    page.getByRole("button", { name: /この会期の下書きを全部公開/ })
  ).toHaveCount(0);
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
