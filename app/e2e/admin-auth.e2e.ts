import type { Page } from "@playwright/test";
import {
  enterLocalAdminTotp,
  LOCAL_ADMIN,
  signInAsAdmin,
} from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";

test.describe("管理画面のログイン", () => {
  test("ログインしていないと、/admin はログイン画面に移る", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "管理者ログイン" })
    ).toBeVisible();
  });

  test("ログインしていないと、/api/admin/ の下は 401 を返す", async ({
    request,
  }) => {
    for (const path of ["/api/admin", "/api/admin/anything"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(401);
    }
  });

  test.describe(() => {
    // 誤ったパスワードでは、認証の API が 401 を返し、ブラウザがそれを console に出す。
    test.use({ allowedConsoleErrors: [/401/] });

    test("誤ったパスワードでは、エラーが出てログインできない", async ({
      page,
    }) => {
      await page.goto("/admin/login");
      await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
      await page.getByLabel("パスワード").fill("wrong-password-for-e2e");
      await page.getByRole("button", { name: "ログイン" }).click();

      await expect(page.getByRole("alert")).toHaveText(
        /ログインできませんでした/
      );
      await expect(page).toHaveURL(/\/admin\/login$/);
      // 入力を直してもう一度送れるように、ボタンが押せる状態に戻る。
      await expect(
        page.getByRole("button", { name: "ログイン" })
      ).toBeEnabled();
    });
  });

  test("正しいパスワードでログインでき、ログアウトできる", async ({ page }) => {
    await signInAsAdmin(page);
    await expect(page.getByText(LOCAL_ADMIN.name)).toBeVisible();

    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);

    // ログアウトしたあとは、管理画面に入れない。
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });
});

test.describe("ログイン画面を、画面の JavaScript が動き出す前に送信する", () => {
  /** ブラウザが送ったリクエストの URL を集める。パスワードが入っていないことを確かめるため。 */
  function collectRequestUrls(page: Page) {
    const urls: string[] = [];
    page.on("request", (request) => {
      urls.push(request.url());
    });
    return urls;
  }

  test.describe(() => {
    test.use({ javaScriptEnabled: false });

    test("JavaScript が動かないときは、パスワードが URL に入らない", async ({
      page,
    }) => {
      const urls = collectRequestUrls(page);
      await page.goto("/admin/login");
      await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
      await page.getByLabel("パスワード").fill(LOCAL_ADMIN.password);
      await page.getByLabel("パスワード").press("Enter");
      await page.waitForLoadState("load");

      expect(page.url()).not.toContain(LOCAL_ADMIN.password);
      expect(urls.join("\n")).not.toContain(LOCAL_ADMIN.password);
    });
  });

  test("スクリプトの読み込みが遅れても、パスワードが URL に入らない", async ({
    page,
  }) => {
    const urls = collectRequestUrls(page);
    // 画面のスクリプトを、合図があるまで止めておく。
    let releaseScripts = () => {};
    const scriptsReleased = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route(
      (url) => url.pathname.endsWith(".js"),
      async (route) => {
        await scriptsReleased;
        await route.continue();
      }
    );

    // モジュールのスクリプトが終わるまで DOMContentLoaded は来ないので、
    // 応答を受け取り始めたところで先に進む。
    await page.goto("/admin/login", { waitUntil: "commit" });
    await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
    await page.getByLabel("パスワード").fill(LOCAL_ADMIN.password);
    await page.getByLabel("パスワード").press("Enter");
    // 送信されていれば、ここで移動が始まる。少し待ってから確かめる。
    await page.waitForTimeout(500);
    expect(page.url()).not.toContain(LOCAL_ADMIN.password);

    // スクリプトを流し、画面が動き出したあとも、URL にパスワードが入っていない。
    releaseScripts();
    await expect(page.getByRole("button", { name: "ログイン" })).toBeEnabled();
    expect(page.url()).not.toContain(LOCAL_ADMIN.password);
    expect(urls.join("\n")).not.toContain(LOCAL_ADMIN.password);

    // 動き出す前に入れた値のまま、ログインできる（続けて認証アプリのコードを入れる）。
    await page.getByRole("button", { name: "ログイン" }).click();
    await enterLocalAdminTotp(page);
    await expect(page).toHaveURL(/\/admin$/);
    expect(urls.join("\n")).not.toContain(LOCAL_ADMIN.password);
  });
});
