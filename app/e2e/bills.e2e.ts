import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 会期・議案の公開ページ。初期データ（db/seed/sample-bills.ts）を使う。

const NOVEMBER = "/sessions/2026-11-regular";

function kindChip(page: Page, name: RegExp) {
  return page
    .getByRole("list", { name: "種類で絞る" })
    .getByRole("link", { name });
}

function resultChip(page: Page, name: RegExp) {
  return page
    .getByRole("list", { name: "結果で絞る" })
    .getByRole("link", { name });
}

test("トップから会期のページ、議案の詳細へ進める", async ({ page }) => {
  await page.goto("/");
  await waitForHydration(page);
  await page
    .getByRole("link", { name: /議案の一覧を見る/ })
    .first()
    .click();
  await expect(page).toHaveURL(NOVEMBER);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "令和8年11月定例会"
  );

  await page
    .getByRole("link", {
      name: "第1号 令和８年度長野県一般会計補正予算（第３号）案",
    })
    .click();
  await expect(page).toHaveURL(`${NOVEMBER}/bills/governor-1`);
  // 審議中の議案は、上程の段階が「いまここ」になる。
  const current = page.locator('li[aria-current="step"]');
  await expect(current).toContainText("上程");
  await expect(current).toContainText("いまここ");
});

test.describe("下書き・ない議案", () => {
  // 404 の応答を、ブラウザが console.error に出すため。
  test.use({ allowedConsoleErrors: [/404/] });

  for (const path of [
    // 下書きの議案（令和8年11月定例会 報第8号）。
    `${NOVEMBER}/bills/report-8`,
    `${NOVEMBER}/bills/governor-999`,
    `${NOVEMBER}/bills/unknown-1`,
    "/sessions/2026-12-regular",
    "/sessions/not-a-session",
  ]) {
    test(`${path} は 404`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "ページが見つかりません"
      );
    });
  }

  test("下書きの議案は、会期のページの一覧に出ない", async ({ page }) => {
    await page.goto(`${NOVEMBER}?kind=report`);
    await expect(page.getByRole("link", { name: /^報第6号/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^報第8号/ })).toHaveCount(0);
  });
});

test.describe("会期のページの絞り込み", () => {
  test("JavaScript が動かなくても、種類と結果で絞り込める", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto(NOVEMBER);
      await kindChip(page, /^条例/).click();
      await expect(page).toHaveURL(`${NOVEMBER}?kind=ordinance#bills`);
      await expect(kindChip(page, /^条例/)).toHaveAttribute(
        "aria-current",
        "true"
      );
      await expect(
        page.getByText("16件のうち 3件を表示しています")
      ).toBeVisible();

      // 採決の前の議案の札は、会期が終わる前は「審議中」、終わったあとは
      // 「結果を確認中」になる（見本の会期は 2026-12-11 に閉会する）。
      // テストを動かす日で結果が変わらないよう、どちらでも通す。
      await resultChip(page, /^(審議中|結果を確認中)/).click();
      await expect(page).toHaveURL(
        new RegExp(
          `${NOVEMBER}\\?kind=ordinance&result=(pending|unrecorded)#bills$`
        )
      );

      await page.getByRole("link", { name: "絞り込みをやめる" }).click();
      await expect(page).toHaveURL(`${NOVEMBER}#bills`);
      await expect(
        page.getByText("16件のうち 16件を表示しています")
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("画面の JavaScript が動いたあとも、同じように絞り込める", async ({
    page,
  }) => {
    await page.goto(NOVEMBER);
    await waitForHydration(page);
    await resultChip(page, /^可決・同意など/).click();
    await expect(page).toHaveURL(`${NOVEMBER}?result=adopted#bills`);
    await expect(
      page.getByText("16件のうち 5件を表示しています")
    ).toBeVisible();
    // 議員提出の意見書4件と、同意した人事案1件。
    await expect(
      page.getByRole("heading", { level: 3, name: /議員提出議案/ })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 3, name: /専決処分報告/ })
    ).toHaveCount(0);
  });
});
