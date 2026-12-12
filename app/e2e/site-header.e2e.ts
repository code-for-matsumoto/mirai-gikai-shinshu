import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// ヘッダーの案内。本家と同じく、どの幅でもメニューのボタン（アイコンだけ）で開閉する。

const NAV_LABELS = [
  "定例会",
  "当初予算",
  "テーマ",
  "検索",
  "議員・会派",
  "用語集",
  "このサイトについて",
];

function siteNav(page: Page) {
  return page.getByRole("navigation", { name: "サイト内の案内" });
}

function menuButton(page: Page) {
  return siteNav(page).locator("summary");
}

test.describe("スマホの幅", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("「メニュー」を押すと案内が開き、選ぶとそのページに移って閉じる", async ({
    page,
  }) => {
    await page.goto("/");
    // 選んだあとに閉じるのは、画面の JavaScript が動き出してから。
    await waitForHydration(page);
    const nav = siteNav(page);
    await expect(menuButton(page)).toHaveText("メニュー");
    // 閉じている間は、案内のリンクは見えず、キーボードでも止まらない。
    await expect(nav.getByRole("link")).toHaveCount(0);

    await menuButton(page).click();
    await expect(nav.getByRole("link")).toHaveText(NAV_LABELS);

    await nav.getByRole("link", { name: "用語集" }).click();
    await expect(page).toHaveURL(/\/glossary$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // ヘッダーはページを移っても残るので、開いたままにならないことを確かめる。
    await expect(nav.getByRole("link")).toHaveCount(0);
  });

  test("案内は本文に重ねて開き、本文を下に押し出さない", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
    const nav = siteNav(page);
    const heading = page.getByRole("heading", { level: 1 });
    const before = await heading.boundingBox();

    await menuButton(page).click();
    await expect(nav.getByRole("link")).toHaveCount(NAV_LABELS.length);
    expect(await heading.boundingBox()).toEqual(before);
    // 案内は、画面の横幅に収まっている。
    const list = await nav.locator("details ul").boundingBox();
    if (!list) {
      throw new Error("案内の位置を取れませんでした。");
    }
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(390);

    // 案内の外（本文）を押すと閉じる。
    await page.mouse.click(195, 800);
    await expect(nav.getByRole("link")).toHaveCount(0);
  });

  test("Tab で案内の外へ出ると閉じる", async ({ page }) => {
    await page.goto("/glossary");
    await waitForHydration(page);
    const nav = siteNav(page);
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(nav.getByRole("link")).toHaveCount(NAV_LABELS.length);

    // ボタンから、案内の7つのリンクを通って、その次（本文）へ。
    for (let i = 0; i < NAV_LABELS.length + 1; i++) {
      await page.keyboard.press("Tab");
    }
    await expect(nav.getByRole("link")).toHaveCount(0);
  });

  test("キーボードで開け、Esc で閉じるとボタンにフォーカスが戻る", async ({
    page,
  }) => {
    await page.goto("/glossary");
    // Esc で閉じるのは、画面の JavaScript が動き出してから。
    await waitForHydration(page);
    const nav = siteNav(page);
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(nav.getByRole("link")).toHaveCount(NAV_LABELS.length);

    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "定例会" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nav.getByRole("link")).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();
  });

  // 幅 320 は、WCAG 2.1 の 1.4.10（リフロー）が求める幅。
  for (const width of [320, 390]) {
    test(`幅 ${width} で、サイト名と「メニュー」が重ならずに1行に並ぶ`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/");
      const home = page.getByRole("banner").getByRole("link").first();
      const homeBox = await home.boundingBox();
      const buttonBox = await menuButton(page).boundingBox();
      if (!homeBox || !buttonBox) {
        throw new Error("ヘッダーの部品の位置を取れませんでした。");
      }
      expect(buttonBox.x).toBeGreaterThan(homeBox.x + homeBox.width);
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(width);
      // 押しやすい大きさ（44px 以上）にしてある。
      expect(buttonBox.height).toBeGreaterThanOrEqual(44);
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }

  // 解説のある議案のページでは、サイト名とボタンの間に「くわしく」のスイッチが入る。
  for (const width of [320, 390]) {
    test(`幅 ${width} の解説のあるページで、サイト名・スイッチ・ボタンが1行に並ぶ`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/sessions/2026-11-regular/bills/governor-1");
      const banner = page.getByRole("banner");
      const home = banner.getByRole("link").first();
      const label = banner.getByText("くわしく", { exact: true });
      const boxes = await Promise.all([
        home.boundingBox(),
        label.boundingBox(),
        menuButton(page).boundingBox(),
      ]);
      const [homeBox, labelBox, buttonBox] = boxes;
      if (!homeBox || !labelBox || !buttonBox) {
        throw new Error("ヘッダーの部品の位置を取れませんでした。");
      }
      expect(labelBox.x).toBeGreaterThan(homeBox.x + homeBox.width);
      expect(buttonBox.x).toBeGreaterThan(labelBox.x + labelBox.width);
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(width);
      // 1行に並んでいる（縦の位置が重なっている）。
      expect(Math.abs(labelBox.y - homeBox.y)).toBeLessThan(homeBox.height);
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }

  test.describe("画面の JavaScript が動かないとき", () => {
    test.use({ javaScriptEnabled: false });

    test("「メニュー」で案内が開き、リンクで移れる", async ({ page }) => {
      await page.goto("/");
      const nav = siteNav(page);
      await menuButton(page).click();
      await expect(nav.getByRole("link")).toHaveText(NAV_LABELS);
      await nav.getByRole("link", { name: "議員・会派" }).click();
      await expect(page).toHaveURL(/\/members$/);
      // 読み込み直したページでは、閉じた状態から始まる。
      await expect(nav.getByRole("link")).toHaveCount(0);
    });
  });
});

test.describe("PC の幅", () => {
  test("本家と同じく、PC の幅でも「メニュー」のボタンで案内を開く", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    const nav = siteNav(page);
    // 閉じている間は、案内のリンクを出さない。
    await expect(menuButton(page)).toBeVisible();
    await expect(nav.getByRole("link")).toHaveCount(0);

    await menuButton(page).click();
    await expect(nav.getByRole("link")).toHaveText(NAV_LABELS);
    // 開いた案内は、ヘッダーの右端に寄せた細めのカードにする。
    const banner = await page.getByRole("banner").boundingBox();
    const list = await nav.locator("details ul").boundingBox();
    if (!banner || !list) {
      throw new Error("ヘッダーと案内の位置を取れませんでした。");
    }
    expect(list.width).toBeLessThan(400);
    expect(list.x + list.width).toBeGreaterThan(banner.x + banner.width - 40);

    await nav.getByRole("link", { name: "当初予算" }).click();
    await expect(page).toHaveURL(/\/budgets$/);
    await expect(nav.getByRole("link")).toHaveCount(0);
  });

  test("トップにも、解説の「くわしく」のスイッチを出す", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("banner").getByRole("checkbox", { name: "くわしく" })
    ).toBeVisible();
  });
});
