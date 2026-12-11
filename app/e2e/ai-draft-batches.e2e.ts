import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 会期の議案の解説の下書きを、AI にまとめて作らせる画面。LLM は呼ばない（起動の前の確認の
// 画面で「やめる」を押す。キーのない環境では、起動のボタンが出ないことを確かめる）。
// e2e/support/seed.ts が、令和2年12月臨時会に議案3件（1件は解説あり）と、途中で止めた
// まとめての実行の記録を入れてある。

const SESSION_NAME = "令和2年12月臨時会";
const FIRST = "通しのテスト用の条例案（まとめて1）";
const SECOND = "通しのテスト用の条例案（まとめて2）";
const WITH_EXPLANATION = "通しのテスト用の条例案（解説あり）";

test("会期を選び、資料を貼って、件数と費用の目安を確かめる（起動はしない）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/ai-drafts");
  await waitForHydration(page);
  await page
    .getByRole("link", { name: "まとめて作らせる", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "AI の下書きをまとめて作らせる"
  );

  await page.getByLabel("会期").selectOption({ label: SESSION_NAME });
  await page.getByRole("button", { name: "この会期の議案を出す" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    SESSION_NAME
  );
  await waitForHydration(page);

  // はじめは、解説も AI の下書きの候補もない議案だけが選ばれている。
  const bills = page.getByRole("group", { name: "下書きを作る議案" });
  await expect(bills.getByRole("checkbox", { name: FIRST })).toBeChecked();
  await expect(bills.getByRole("checkbox", { name: SECOND })).toBeChecked();
  const withExplanation = bills.getByRole("checkbox", {
    name: WITH_EXPLANATION,
  });
  await expect(withExplanation).not.toBeChecked();
  await expect(bills).toContainText("解説あり");

  // 選んだ件数に合わせて、費用の目安が変わる。
  const estimate = page.getByRole("region", { name: "費用の目安" });
  await expect(estimate).toContainText(/選んでいる議案 2件 × 1件 \$[\d.]+/);
  await bills.getByRole("checkbox", { name: SECOND }).uncheck();
  await expect(estimate).toContainText(/選んでいる議案 1件 × 1件 \$[\d.]+/);
  await bills.getByRole("checkbox", { name: SECOND }).check();

  // 資料を貼る（架空の文）。
  await page
    .getByLabel("AI に渡す出典1の資料の名前")
    .fill("通しのテスト用の会期の資料");
  await page.getByLabel("AI に渡す出典1の出した者").fill("架空の県 総務部");
  await page
    .getByLabel("AI に渡す出典1の資料の URL（PDF なら PDF）")
    .fill("https://example.com/e2e/batch-source.pdf");
  await page.getByLabel("AI に渡す出典1の確かめた日").fill("2020-12-10");
  await page
    .getByLabel("AI に渡す出典1の資料の本文")
    .fill(
      "通しのテスト用の資料です。架空の手数料を 300 円から 400 円にします。"
    );
  await checkAccessibility(page);

  const start = page.getByRole("button", {
    name: "選んだ議案の下書きを、AI にまとめて作らせる",
  });
  const unavailable = page.getByText(
    "AI を呼ぶための設定がされていないため、使えません。"
  );
  // キーのない環境（CI）では、足りない設定の名前を出し、起動のボタンを出さない。
  // キーのある手元では、確認の画面まで進めて「やめる」を押す（LLM は呼ばない）。
  await expect(start.or(unavailable)).toBeVisible();
  if (await unavailable.isVisible()) {
    await expect(page.getByText(/足りない設定: .*API_KEY/)).toBeVisible();
    await expect(start).toHaveCount(0);
    return;
  }
  await start.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    `${SESSION_NAME}の2件の議案の下書きを、AI に作らせますか`
  );
  await expect(dialog).toContainText(
    "貼った資料1件を、議案ごとに AI に渡します"
  );
  await expect(dialog).toContainText(/費用の目安は \$[\d.]+ です/);
  await expect(dialog.getByRole("button", { name: "作らせる" })).toBeVisible();
  await dialog.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toHaveCount(0);
  // 起動していない（実行中の記録がない）。
  await expect(page.getByText("まとめて作っているところです")).toHaveCount(0);
});

test("まとめての実行の結果の画面に、議案ごとの状態と解説の画面へのリンクが出る", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/ai-drafts");
  const batches = page.getByRole("region", {
    name: /会期の議案の解説をまとめて作らせた記録/,
  });
  await expect(batches).toContainText("管理者が止めた");
  await batches.getByRole("link", { name: `${SESSION_NAME}の2件` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    SESSION_NAME
  );
  await waitForHydration(page);

  const items = page.getByRole("region", { name: "議案ごとの結果" });
  await expect(items).toContainText("ほかで作っている最中だった");
  await expect(items).toContainText("作らなかった");
  // 終わった実行には「止める」を出さない。
  await expect(page.getByRole("button", { name: "止める" })).toHaveCount(0);
  await checkAccessibility(page);

  await items.getByRole("link", { name: new RegExp(FIRST) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "解説「ふつう」"
  );
});
