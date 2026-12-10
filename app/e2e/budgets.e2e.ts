import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 管理画面で当初予算の年度を足し、数字を入れて公開し、公開ページに出るまでの流れ（#37）。
// 公開は、当初予算を公開するときに確かめる項目（1・2・3・4・5・7・8）の
// すべてにチェックしないとできない（docs/shinshu/publish-checklist.md）。
// 年度は、ほかのテストや初期データ（令和8年度）と重ならない令和2年度にする。
// 結びつける会期（令和2年8月臨時会）と議案（第923号）は e2e/support/seed.ts が入れる。
// 数字は、テストのために作った架空のもの。

const PUBLIC_PATH = "/budgets/2020";
const SESSION_PATH = "/sessions/2020-08-extraordinary";
const BILL_TITLE = "通しのテスト用の予算案（当初予算）";

/** 確かめる項目（1・2・3・4・5・7・8）の文。チェックボックスの名前に入っている。 */
const BUDGET_CHECKLIST = [
  /議案の番号・件名・会期・結果が、県議会のページと合っている/,
  /数字を、出典と1つずつ照らし合わせた/,
  /審議中か結果が出たかに合った書き方になっている/,
  /書いてあることには、どれも出典がある/,
  /出典のリンクを開いて、目当ての資料が出ることを確かめた/,
  /県・県議会の文章を長く写していない/,
  /よい・わるいを決めつける語と、主語のない文がない/,
];

test("当初予算の年度を足し、数字を入れて確かめて公開すると、公開ページと会期のページに出る", async ({
  page,
}) => {
  // 公開する前は、公開ページは 404。
  const before = await page.request.get(PUBLIC_PATH);
  expect(before.status()).toBe(404);

  await signInAsAdmin(page);
  await page.goto("/admin/budgets");
  await waitForHydration(page);
  await page.getByLabel("年度（西暦）").fill("2020");
  await page.getByRole("button", { name: "下書きを作る" }).click();
  await expect(page).toHaveURL(/\/admin\/budgets\/\d+/);
  await expect(page.getByRole("status")).toHaveText(
    /当初予算の下書きを作りました。/
  );
  await expect(page.getByText("まだ公開できません")).toBeVisible();
  await waitForHydration(page);

  // 時点・会期・総額。金額は千円の単位で、カンマ付きでも入れられる。
  await page.getByLabel("時点の日付").fill("2020-02-05");
  await page.getByLabel("審議する会期").selectOption({
    label: "令和2年8月臨時会",
  });
  await page.getByLabel("総額（千円）", { exact: true }).fill("1,000");
  await page.getByLabel("前の年度の当初予算の総額（千円。任意）").fill("900");

  // 歳出の行。2行目の合計は総額と合わない（確かめてほしいことに出る）。
  const row = (section: RegExp | string, index: number, field: string) =>
    page.getByLabel(new RegExp(`^${section}の${index}行目の${field}$`));
  const expenditure = "歳出（分野ごと。目的別の款）";
  await row(expenditure, 1, "名前").fill("通しのテストの費目A");
  await row(expenditure, 1, "金額（千円）").fill("400");
  await row(expenditure, 1, "前の年度の金額（千円）").fill("500");
  await row(expenditure, 2, "名前").fill("通しのテストの費目B");
  await row(expenditure, 2, "金額（千円）").fill("700");
  await row(expenditure, 2, "前の年度の金額（千円）").fill("400");
  // 名前だけで金額のない行は、欄ごとの誤りになる。
  await row(expenditure, 3, "名前").fill("通しのテストの費目C");

  await page
    .getByLabel("主な事業の1行目の事業の名前")
    .fill("通しのテストの事業");
  await page.getByLabel("主な事業の1行目の区分").selectOption({
    label: "新しい事業",
  });
  await page
    .getByLabel("主な事業の1行目のひとことの説明")
    .fill("テストのために書いた、架空の事業の説明です。");

  await page.getByLabel("出典の1行目の資料の名前").fill("通しのテストの資料");
  await page
    .getByLabel("出典の1行目の URL")
    .fill("https://example.com/e2e/budget.html");
  await page.getByLabel("出典の1行目の確かめた日").fill("2020-02-06");

  await page.getByRole("checkbox", { name: new RegExp(BILL_TITLE) }).check();

  const save = page.getByRole("button", { name: "保存する（下書き）" });
  await save.click();
  await expect(row(expenditure, 3, "金額（千円）")).toHaveAttribute(
    "aria-invalid",
    "true"
  );
  await expect(page.getByText("金額を入れてください").first()).toBeVisible();

  // 3行目を空に戻すと、保存できる。
  await row(expenditure, 3, "名前").fill("");
  await save.click();
  await expect(page.getByRole("status")).toHaveText(
    /当初予算を保存しました（下書き）。/
  );
  await expect(
    page.getByText(
      "歳出の行の合計（1,100千円）が、総額（1,000千円）と合いません（差 +100千円）。"
    )
  ).toBeVisible();

  // 行の合計を直して保存し直す。
  await row(expenditure, 1, "金額（千円）").fill("300");
  await save.click();
  await expect(page.getByRole("status")).toHaveText(
    /当初予算を保存しました（下書き）。/
  );
  await expect(page.getByText(/と合いません/)).toHaveCount(0);

  // 確かめる項目のすべてにチェックするまで、公開できない。
  const checklist = page.getByRole("group", { name: "公開の前に確かめる項目" });
  await expect(checklist.getByRole("checkbox")).toHaveCount(7);
  const publish = page.getByRole("button", { name: "公開する" });
  for (const name of BUDGET_CHECKLIST) {
    await expect(publish).toBeDisabled();
    await checklist.getByRole("checkbox", { name }).check();
  }
  await publish.click();
  await expect(page.getByRole("status")).toHaveText(/当初予算を公開しました。/);

  // 操作の記録に、どの年度を公開したかが残る。
  await page.goto("/admin/audit-logs?target=budget");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "令和2年度 当初予算" })
      .filter({ hasText: "当初予算を公開" })
  ).toHaveCount(1);

  // 公開ページ: 時点・総額・分野（金額の多い順の表）・主な事業・関係する議案・出典。
  await page.goto(PUBLIC_PATH);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "令和2年度の当初予算案"
  );
  await expect(
    page
      .getByText("令和2年2月5日に発表された当初予算案の数字です。", {
        exact: false,
      })
      .first()
  ).toBeVisible();
  const table = page.getByRole("region", {
    name: "何に使うか（歳出）の金額（多い順）（表）",
  });
  const rows = table.getByRole("row");
  await expect(rows.nth(1)).toContainText("通しのテストの費目B");
  await expect(rows.nth(1)).toContainText("70万円");
  await expect(rows.nth(1)).toContainText("700千円");
  await expect(rows.nth(1)).toContainText("30万円増（75.0%増）");
  await expect(rows.nth(2)).toContainText("通しのテストの費目A");
  await expect(rows.nth(2)).toContainText("20万円減（40.0%減）");
  await expect(
    page.getByRole("heading", { name: "通しのテストの事業" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "通しのテストの資料" })
  ).toHaveAttribute("href", "https://example.com/e2e/budget.html");
  await page.getByRole("link", { name: BILL_TITLE }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(BILL_TITLE);

  // 会期のページから、当初予算のページへ辿れる。
  await page.goto(SESSION_PATH);
  const budgetSection = page.getByRole("region", { name: "当初予算" });
  await budgetSection
    .getByRole("link", { name: /令和2年度の当初予算を、分野ごとに見る/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`${PUBLIC_PATH}$`));

  // 非公開に戻すと、公開ページは 404 になる。
  await page.goto("/admin/budgets");
  await page.getByRole("link", { name: "令和2年度", exact: true }).click();
  await waitForHydration(page);
  await page.getByRole("button", { name: "非公開（下書き）に戻す" }).click();
  const dialog = page.getByRole("dialog", {
    name: "この当初予算を非公開（下書き）にしますか",
  });
  await dialog.getByRole("button", { name: "非公開にする" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /当初予算を非公開（下書き）にしました。/
  );
  const after = await page.request.get(PUBLIC_PATH);
  expect(after.status()).toBe(404);
});
