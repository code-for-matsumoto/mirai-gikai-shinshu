import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// AI の解説の下書き（#34）。LLM は呼ばない。e2e/support/seed.ts が、議案（第914号）に
// 作り終えた下書き（架空の文）と、人が書いた「ふつう」の書きかけの版を入れてある。

const BILL_TITLE = "通しのテスト用の条例案（AI の下書き）";

test("AI の下書きを出典と見比べ、確かめてから解説に取り込むと、書きかけの版が置き換わる（公開はされない）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/bills?status=draft");
  await page.getByRole("link", { name: BILL_TITLE }).click();
  await waitForHydration(page);
  await page.getByRole("link", { name: /直す・公開する.*ふつう/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "解説「ふつう」"
  );
  await waitForHydration(page);

  // 下書きと、出典との対応・資料になかったことが出る。
  const section = page.getByRole("region", { name: "AI の下書き" });
  await expect(section).toContainText("AI の下書きの見出し（ふつう）");
  const claims = section.getByRole("region", { name: "出典との対応" });
  await expect(claims).toContainText("手数料を 300 円から 400 円にする");
  await expect(claims).toContainText("[1] 通しのテスト用の説明資料");
  await expect(claims).toContainText("この文が出典の中に見つかりました");
  await expect(claims).toContainText(
    "この文が出典の中に見つかりません。資料で確かめてください"
  );
  await expect(
    section.getByRole("region", { name: /資料になかったこと/ })
  ).toContainText("値上げの理由は、資料に書かれていませんでした。");
  // 実行の記録に、使った量と費用の目安が出る。
  await expect(section).toContainText("$0.0414");
  await checkAccessibility(page);

  // 取り込む前は、人が書いた版のまま。
  await expect(page.getByLabel("見出し")).toHaveValue(
    "人が書いた見出し（AI の下書きで置き換わる）"
  );

  await page
    .getByRole("button", { name: /この下書きを解説に取り込む/ })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("いまの書きかけの版は残りません");
  await dialog.getByRole("button", { name: "取り込む" }).click();

  await expect(page.getByRole("status")).toContainText(
    "AI の下書きを解説に取り込みました。"
  );
  await expect(page.getByLabel("見出し")).toHaveValue(
    "AI の下書きの見出し（ふつう）"
  );
  await expect(page.getByLabel("どう作ったか")).toHaveValue("ai_draft");
  await expect(
    page.getByLabel("出典1の資料の名前", { exact: true })
  ).toHaveValue("通しのテスト用の説明資料");
  // 公開はされない。
  await expect(
    page.getByRole("button", { name: "「ふつう」を公開する" })
  ).toBeVisible();
  await expect(section).toContainText("取り込み済み");
});

test("AI の下書きの記録の画面に、使った量と費用の目安が出る", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/ai-drafts");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "AI の下書き"
  );
  const runs = page.getByRole("region", { name: /最近の記録/ });
  await expect(runs.getByRole("link", { name: /AI の下書き/ })).toBeVisible();
  await expect(runs).toContainText("5,200／3,100");
});
