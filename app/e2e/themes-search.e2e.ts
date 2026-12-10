import type { Page } from "@playwright/test";
import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// テーマ・注目の議案・検索。
// 公開ページは初期データ（db/seed/sample-bills.ts・sample-explanations.ts・
// sample-themes.ts と、マイグレーションが入れる初期のテーマ）を使う。
// 管理画面の流れは e2e/support/seed.ts の議案（第913号）を使う。

/** 下書きの議案（令和8年11月定例会 報第8号）の件名。公開ページに出てはいけない。 */
const DRAFT_TITLE = "総合教育センター敷地内の事故に係る損害賠償の専決処分報告";
const NOVEMBER_FIRST = "令和８年度長野県一般会計補正予算（第３号）案";

async function search(page: Page, form: string, query: string) {
  const landmark = page.getByRole("search", { name: form });
  await landmark.getByRole("searchbox").fill(query);
  await landmark.getByRole("button", { name: "探す" }).click();
}

async function expectSearchResults(page: Page, query: string) {
  await expect(page).toHaveURL(
    `/search?q=${encodeURIComponent(query).replace(/%20/g, "+")}`
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `「${query}」の検索結果`
  );
}

test.describe("画面の JavaScript が動かないとき", () => {
  test.use({ javaScriptEnabled: false });

  test("トップの検索のフォームは、ふつうの GET のフォームとして送れる", async ({
    page,
  }) => {
    await page.goto("/");
    // 件名にない語（公開している解説の本文にだけある語）でも見つかる。
    await search(page, "議案を探す", "道路と橋");
    await expectSearchResults(page, "道路と橋");
    await expect(
      page.getByRole("heading", { level: 2, name: "1件見つかりました" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: new RegExp(NOVEMBER_FIRST) })
    ).toBeVisible();

    // 検索のページのフォームからも、もう一度探せる。入れた語が残っている。
    await expect(
      page.getByRole("search", { name: "議案を探す" }).getByRole("searchbox")
    ).toHaveValue("道路と橋");
    await search(page, "議案を探す", "見つからないことば");
    await expectSearchResults(page, "見つからないことば");
    await expect(
      page.getByRole("heading", { level: 2, name: "見つかりませんでした" })
    ).toBeVisible();

    // 空のまま送ると、結果を出さずに、探し方を出す。
    await search(page, "議案を探す", "");
    await expect(page).toHaveURL("/search?q=");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "議案を探す"
    );
    await expect(
      page.getByText("探したいことばを入れてください。")
    ).toBeVisible();
  });
});

test("画面の JavaScript が動いたあとも、検索のフォームで探せる。下書きの議案は出ない", async ({
  page,
}) => {
  await page.goto("/search");
  await waitForHydration(page);
  // 2文字の語でも探せる。下書きの議案（報第8号）は出ない。
  await search(page, "議案を探す", "事故");
  await expectSearchResults(page, "事故");
  await expect(
    page.getByRole("link", { name: /交通事故に係る損害賠償の専決処分報告/ })
  ).not.toHaveCount(0);
  await expect(page.getByText(DRAFT_TITLE)).toHaveCount(0);

  // 空白で区切った語は、すべてを含む議案だけ。
  await search(page, "議案を探す", "補正予算 第３号");
  await expectSearchResults(page, "補正予算 第３号");
  await expect(
    page.getByRole("link", { name: new RegExp(NOVEMBER_FIRST) })
  ).toBeVisible();
});

test("検索のページは、キャッシュさせず、検索エンジンに載せない", async ({
  request,
}) => {
  const response = await request.get("/search?q=予算");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(response.headers()["x-robots-tag"]).toBe("noindex");
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("トップに注目の議案とテーマが出て、テーマのページに進める", async ({
  page,
}) => {
  await page.goto("/");
  await waitForHydration(page);
  const featured = page.getByRole("region", {
    name: "注目の議案",
    exact: true,
  });
  await expect(
    featured.getByRole("link", { name: new RegExp(NOVEMBER_FIRST) })
  ).toBeVisible();
  // 注目に指定してあっても、下書きの議案は出ない。
  await expect(page.getByText(DRAFT_TITLE)).toHaveCount(0);

  await page
    .getByRole("region", { name: "テーマから探す" })
    .getByRole("link", { name: /子育て/ })
    .click();
  await expect(page).toHaveURL("/themes/childcare");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "子育てに関わる議案"
  );
});

test.describe("ないテーマ", () => {
  test.use({ allowedConsoleErrors: [/404/] });

  test("/themes/no-such-theme は 404", async ({ page }) => {
    const response = await page.goto("/themes/no-such-theme");
    expect(response?.status()).toBe(404);
  });
});

test("管理画面で議案にテーマを付け、注目の議案にすると、公開ページに出る", async ({
  page,
}) => {
  const title = "通しのテスト用の条例案（テーマと注目）";
  await signInAsAdmin(page);
  await page.goto("/admin/bills");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
  await waitForHydration(page);
  const adminUrl = page.url();

  await page.getByRole("checkbox", { name: "環境" }).check();
  await page.getByRole("button", { name: "テーマを保存する" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /議案のテーマを保存しました。/
  );

  await page.getByRole("button", { name: "注目の議案にする" }).click();
  await expect(page.getByRole("status")).toHaveText(/注目の議案にしました。/);

  // テーマのページと、トップの「注目の議案」に出る。
  await page.goto("/themes/environment");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(
    page.getByRole("list", { name: "この議案のテーマ" }).getByRole("link")
  ).toHaveText("環境");
  await page.goto("/");
  await expect(
    page
      .getByRole("region", { name: "注目の議案", exact: true })
      .getByRole("link", { name: new RegExp(title) })
  ).toBeVisible();

  // 外す（確認の画面をはさむ）と、トップに出なくなる。
  await page.goto(adminUrl);
  await waitForHydration(page);
  await page.getByRole("button", { name: "注目の議案から外す" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "外す" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /注目の議案から外しました。/
  );
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(
    0
  );
});

test.describe("テーマの管理", () => {
  test.use({ allowedConsoleErrors: [/404/] });

  test("テーマを足し、直し、消せる", async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto("/admin/themes");
    await waitForHydration(page);

    await page.getByLabel("URL に使う名前").fill("e2e-theme");
    await page.getByLabel("名前", { exact: true }).fill("通しのテスト");
    await page.getByLabel("短い説明").fill("通しのテストで足したテーマです。");
    await page.getByRole("button", { name: "テーマを足す" }).click();
    await expect(page.getByRole("status")).toHaveText(/テーマを足しました。/);

    await page.goto("/themes");
    await expect(
      page.getByRole("link", { name: /通しのテスト/ })
    ).toBeVisible();

    await page.goto("/admin/themes");
    await page.getByRole("link", { name: "通しのテスト", exact: true }).click();
    // 一覧の画面にも「名前」の欄（足すフォーム）があるので、編集の画面に移るまで待つ。
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "テーマ「通しのテスト」"
    );
    await waitForHydration(page);
    await page
      .getByLabel("名前", { exact: true })
      .fill("通しのテスト（直した）");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByRole("status")).toHaveText(/テーマを保存しました。/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "通しのテスト（直した）"
    );

    await page.getByRole("button", { name: "このテーマを消す" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "消す" })
      .click();
    await expect(page.getByRole("status")).toHaveText(/テーマを消しました。/);

    const response = await page.goto("/themes/e2e-theme");
    expect(response?.status()).toBe(404);
  });
});
