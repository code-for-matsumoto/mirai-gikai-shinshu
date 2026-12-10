import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 質問の要約（#38）。公開ページでの見え方、管理画面で書いて公開する流れ、AI の下書きの取り込み。
// 要約は db/seed/sample-question-summaries.ts の架空のもの（試田 一郎は公開済み、例山 花子は
// AI の下書きだけ）。仮野 みどりの要約は、このテストが作る。LLM は呼ばない。

const SESSION_PATH = "/sessions/2026-11-regular";

/** 質問の要約を公開するときに確かめる項目（1・2・4・5・6・7・8・11）の文。 */
const QUESTION_SUMMARY_CHECKLIST = [
  /議案の番号・件名・会期・結果が、県議会のページと合っている/,
  /金額・日付・人数などの数字を、出典と1つずつ照らし合わせた/,
  /書いてあることには、どれも出典がある/,
  /出典のリンクを開いて、目当ての資料が出ることを確かめた/,
  /請願者などの私人の名前・住所・連絡先が入っていない/,
  /県・県議会の文章を長く写していない/,
  /よい・わるいを決めつける語と、主語のない文がない/,
  /下書きを直した人とは別の人が、この一覧を確かめた/,
];

test("公開している要約は、発言通告のページで開いて読め、会議録の PDF のページへリンクする", async ({
  page,
}) => {
  await page.goto(`${SESSION_PATH}/questions`);
  await waitForHydration(page);
  await page
    .getByText("質問と答えの要約を読む（試田 一郎）", { exact: false })
    .click();
  await expect(page.getByText("見本の森の手入れ")).toBeVisible();
  await expect(page.getByText("答え（交通政策局長）")).toBeVisible();
  const pdf = page.getByRole("link", {
    name: "見本の会議録（令和8年11月定例会 第4号）",
  });
  await expect(pdf).toHaveAttribute(
    "href",
    "https://example.com/sample/minutes-04.pdf#page=12"
  );
  await expect(page.getByText(/PDF の12〜18ページ/)).toBeVisible();
  await expect(page.getByText("最終確認日: 令和8年12月10日")).toBeVisible();
  await checkAccessibility(page);

  // 議員のページにも出る。
  await page.getByRole("link", { name: "試田 一郎" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("試田 一郎");
  const section = page.getByRole("region", {
    name: "本会議での質問（発言通告）",
  });
  await section.getByText("質問と答えの要約を読む").click();
  await expect(section.getByText("見本の地域の路線バス")).toBeVisible();
});

test("管理画面で発言者の要約を書き、確かめる項目にチェックして公開すると、公開ページに出る", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/question-notices");
  await page.getByRole("link", { name: "令和8年11月定例会" }).click();
  await waitForHydration(page);
  await page
    .getByRole("button", { name: /要約を書く\s*（仮野 みどり）/ })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "質問の要約: 一般質問（仮野 みどり）"
  );
  await waitForHydration(page);
  await checkAccessibility(page);

  // 項目と出典がそろうまでは公開できない。
  await expect(
    page.getByText("項目を1つ以上と、会議録の出典（すべての欄）を保存すると")
  ).toBeVisible();

  const form = page.getByRole("region", { name: "書く・直す" });
  await form.getByLabel("会議録の名前").fill("通しのテスト用の会議録");
  await form
    .getByLabel("会議録の PDF の URL")
    .fill("https://example.com/e2e/minutes.pdf");
  await form
    .getByLabel("PDF が載っているページの URL")
    .fill("https://example.com/e2e/minutes.html");
  await form.getByLabel("PDF のページ（はじめ）").fill("30");
  await form.getByLabel("PDF のページ（おわり）").fill("34");
  await form.getByLabel("確かめた日").fill("2026-12-11");
  await form.getByLabel("項目1の見出し").fill("通しのテスト用の見出し");
  await form
    .getByLabel("項目1の発言通告の項目")
    .selectOption("見本の項目：観光の振興について");
  await form
    .getByLabel("項目1の何を聞いたか")
    .fill("通しのテスト用に、観光の案内をどう増やすかを尋ねた。");
  await form
    .getByLabel("項目1の答え1の答えた人（役職）")
    .fill("観光スポーツ部長");
  await form
    .getByLabel("項目1の答え1のどう答えたか")
    .fill("通しのテスト用に、案内板を増やすと答えた。");
  await form.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByRole("status")).toHaveText(/要約を保存しました。/);

  await waitForHydration(page);
  const publish = page.getByRole("button", { name: "要約を公開する" });
  for (const name of QUESTION_SUMMARY_CHECKLIST) {
    await expect(publish).toBeDisabled();
    await page.getByRole("checkbox", { name }).check();
  }
  await publish.click();
  await expect(page.getByRole("status")).toHaveText(/要約を公開しました。/);

  // 操作の記録に、どの要約を公開したかが残る（要約の本文は残さない）。
  await page.goto("/admin/audit-logs");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "令和8年11月定例会の一般質問（仮野 みどり）の要約" })
      .filter({ hasText: "質問の要約を公開" })
  ).toHaveCount(1);

  await page.goto(`${SESSION_PATH}/questions`);
  await page
    .getByText("質問と答えの要約を読む（仮野 みどり）", { exact: false })
    .click();
  await expect(page.getByText("通しのテスト用の見出し")).toBeVisible();
  await expect(
    page.getByText("発言通告の項目: 見本の項目：観光の振興について")
  ).toBeVisible();
});

test("AI の下書きを、会議録との対応を見てから要約に取り込む（公開はしない）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/question-notices");
  await page.getByRole("link", { name: "令和8年11月定例会" }).click();
  await page.getByRole("link", { name: /要約を開く\s*（例山 花子）/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "質問の要約: 代表質問（例山 花子）"
  );
  const ai = page.getByRole("region", { name: "AI の下書き" });
  await expect(ai.getByText("見本の保育所の空き")).toBeVisible();
  await expect(
    ai.getByText("貼った会議録の中に見つかりません。会議録で確かめてください")
  ).toBeVisible();

  await waitForHydration(page);
  await ai
    .getByRole("button", {
      name: "この下書きを要約に取り込む（書きかけの版を置き換える）",
    })
    .click();
  await page
    .getByRole("dialog", { name: "AI の下書きを要約に取り込みますか" })
    .getByRole("button", { name: "取り込む" })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    /AI の下書きを要約に取り込みました。/
  );
  const form = page.getByRole("region", { name: "書く・直す" });
  await expect(form.getByLabel("項目1の見出し")).toHaveValue(
    "見本の保育所の空き"
  );
  await expect(form.getByLabel("どう作ったか")).toHaveValue("ai_draft");
  await expect(form.getByLabel("PDF のページ（はじめ）")).toHaveValue("12");
  // 公開はしない。
  await expect(
    page.getByRole("heading", { level: 2, name: /^公開/ })
  ).toContainText("下書き");
});
