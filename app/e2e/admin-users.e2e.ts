import type { Browser, Page, TestInfo } from "@playwright/test";
import { LOCAL_ADMIN, signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";
import { generateTotpCode } from "./support/totp.ts";

// 管理者の追加・停止と、パスワードの変更・2要素認証の流れ。
// 管理者には全員に2要素認証を求める。済ませるまで、アカウントの画面のほかは使えない。
// ローカルの管理者（LOCAL_ADMIN。2要素認証を有効にしてある）は、ほかのテストも使うので、
// 停止も、2要素認証の設定し直しもしない。
// テストで足す管理者は、ほかのテストと重ならないメールアドレスにする。

type NewAdmin = { name: string; email: string; password: string };

function uniqueAdmin(testInfo: TestInfo, label: string): NewAdmin {
  const suffix = `${testInfo.project.name}-${Date.now()}-${testInfo.workerIndex}`;
  return {
    name: `通しのテスト ${label} ${suffix}`,
    email: `e2e-${label}-${suffix}@example.com`,
    password: "temporary-password-e2e",
  };
}

/**
 * 別のブラウザのコンテキスト（別の人）を開く。fixtures の `page` と同じく、
 * JavaScript のエラーと console.error を集め、テストの終わりに確かめる。
 */
async function openOtherPerson(browser: Browser, allowed: RegExp[] = []) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    const text = message.text();
    if (!allowed.some((pattern) => pattern.test(text))) {
      errors.push(`console.error: ${text}`);
    }
  });
  return {
    page,
    async close() {
      await context.close();
      expect(errors, "ページで JavaScript のエラーが出ていない").toEqual([]);
    },
  };
}

async function submitPassword(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();
}

/** 管理者の画面から、管理者を1人足す。 */
async function addAdmin(page: Page, admin: NewAdmin) {
  await page.goto("/admin/users");
  await waitForHydration(page);
  const form = page.getByRole("region", { name: "管理者を追加する" });
  await form.getByLabel("表示名").fill(admin.name);
  await form.getByLabel("メールアドレス").fill(admin.email);
  await form.getByLabel("仮のパスワード").fill(admin.password);
  await form.getByRole("button", { name: "管理者を追加する" }).click();
  await expect(page).toHaveURL(/notice=admin_created/);
  // 仮のパスワードは、URL にも画面にも出さない。
  expect(page.url()).not.toContain(admin.password);
  await expect(page.getByRole("status")).toContainText("管理者を追加しました");
  await expect(page.getByText(admin.email, { exact: true })).toBeVisible();
  expect(await page.content()).not.toContain(admin.password);
}

/** アカウントの画面で、自分のパスワードを変える。画面の JavaScript が動き出してから呼ぶ。 */
async function changePassword(p: Page, current: string, next: string) {
  const section = p.getByRole("region", { name: "パスワードの変更" });
  await section.getByLabel("いまのパスワード").fill(current);
  await section.getByLabel("新しいパスワード", { exact: true }).fill(next);
  await section.getByLabel("新しいパスワード（もう一度）").fill(next);
  await section.getByRole("button", { name: "パスワードを変える" }).click();
  await expect(p).toHaveURL(/notice=password_changed/);
  await expect(p.getByRole("status")).toContainText("パスワードを変えました");
}

/**
 * アカウントの画面で、2要素認証を有効にする（QR の表示 → コードの確認 →
 * バックアップコードの表示）。画面に出た鍵（このテストだけで使う）を返す。
 * 画面の JavaScript が動き出してから呼ぶ。
 */
async function enableTwoFactor(
  p: Page,
  password: string,
  options: { checkA11y?: boolean } = {}
): Promise<string> {
  const twoFactor = p.getByRole("region", { name: "2要素認証" });
  await twoFactor.getByLabel("いまのパスワード").fill(password);
  await twoFactor
    .getByRole("button", { name: "2要素認証の設定を始める" })
    .click();
  const secretText = await twoFactor.getByTestId("totp-secret").textContent();
  const secret = (secretText ?? "").replace(/\s/g, "");
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  await expect(twoFactor.getByRole("img", { name: /QR コード/ })).toBeVisible();
  // 設定の途中も、アカウントの画面のまま（ほかの画面に移されない）。
  await expect(p).toHaveURL(/\/admin\/account/);
  if (options.checkA11y) {
    await checkAccessibility(p);
  }

  await twoFactor
    .getByLabel("認証アプリのコード（6桁）")
    .fill(generateTotpCode(secret));
  await twoFactor.getByRole("button", { name: "確かめて有効にする" }).click();
  const backupCodes = twoFactor.getByRole("list", {
    name: "バックアップコード",
  });
  await expect(backupCodes.getByRole("listitem")).toHaveCount(10);
  if (options.checkA11y) {
    await checkAccessibility(p);
  }
  // 秘密とバックアップコードは、URL に入らない。
  expect(p.url()).not.toContain(secret);
  return secret;
}

/**
 * アカウントの画面で済ませることが残っている人は、ほかの画面を開くとアカウントの画面に
 * 移され、管理者用の API は 403 になる。
 */
async function expectOnlyAccountPage(
  p: Page,
  notice: "must_change_password" | "must_enable_two_factor"
) {
  await p.goto("/admin/bills");
  await expect(p).toHaveURL(new RegExp(`/admin/account\\?notice=${notice}$`));
  const api = await p.request.get("/api/admin/assembly-site-imports");
  expect(api.status()).toBe(403);
  await waitForHydration(p);
}

/** ほかの画面と、管理者用の API を使える。 */
async function expectAllAdminPages(p: Page) {
  await p.goto("/admin/bills");
  await expect(p).toHaveURL(/\/admin\/bills$/);
  const api = await p.request.get("/api/admin/assembly-site-imports");
  expect(api.status()).not.toBe(401);
  expect(api.status()).not.toBe(403);
}

test("管理者を足し、足した人はパスワードを変えて2要素認証を有効にするまで、アカウントの画面のほかは使えない", async ({
  page,
  browser,
}, testInfo) => {
  const admin = uniqueAdmin(testInfo, "add");
  const newPassword = "changed-password-e2e";

  await signInAsAdmin(page);
  await addAdmin(page, admin);

  const other = await openOtherPerson(browser);
  const p = other.page;

  // 仮のパスワードでログインすると、アカウントの画面に移り、ほかの画面には入れない。
  await submitPassword(p, admin.email, admin.password);
  await expect(p).toHaveURL(/\/admin\/account\?notice=must_change_password/);
  await expectOnlyAccountPage(p, "must_change_password");
  const guide = p.getByRole("region", {
    name: "管理画面を使う前に、次のことを済ませてください",
  });
  await expect(guide.getByRole("listitem")).toHaveCount(2);
  // 2要素認証は、パスワードを変えるまで始められない。
  await expect(
    p.getByRole("button", { name: "2要素認証の設定を始める" })
  ).toHaveCount(0);

  await changePassword(p, admin.password, newPassword);

  // パスワードを変えても、2要素認証を有効にするまでは、ほかの画面には入れない。
  await expectOnlyAccountPage(p, "must_enable_two_factor");
  await expect(p.getByRole("status")).toContainText(
    "2要素認証が有効になっていません"
  );
  await expect(guide.getByRole("listitem")).toHaveCount(1);
  await checkAccessibility(p);

  const secret = await enableTwoFactor(p, newPassword, { checkA11y: true });

  // 有効にすると、ほかの画面にも入れる。
  await p.getByRole("link", { name: "管理画面のトップへ" }).click();
  await expect(p).toHaveURL(/\/admin$/);
  await expectAllAdminPages(p);

  // 開き直すと、バックアップコードはもう出ない。案内も出ない。
  await p.goto("/admin/account");
  await waitForHydration(p);
  await expect(p.getByRole("list", { name: "バックアップコード" })).toHaveCount(
    0
  );
  await expect(p.getByText("2要素認証は有効です")).toBeVisible();
  await expect(guide).toHaveCount(0);

  // ログアウトして、パスワードと認証アプリのコードでログインし直す。
  await p.getByRole("button", { name: "ログアウト" }).click();
  await expect(p).toHaveURL(/\/admin\/login$/);
  await submitPassword(p, admin.email, newPassword);
  const codeInput = p.getByLabel("認証アプリのコード（6桁）");
  await expect(codeInput).toBeFocused();
  await checkAccessibility(p);
  await codeInput.fill(generateTotpCode(secret));
  await p.getByRole("button", { name: "確かめる" }).click();
  await expect(p).toHaveURL(/\/admin$/);
  await expect(
    p.getByRole("heading", { level: 1, name: "管理画面" })
  ).toBeVisible();
  await other.close();

  // 操作の記録に、追加・パスワードの変更・2要素認証の有効化が残る。
  await page.goto("/admin/audit-logs?target=admin");
  const entries = page.getByRole("listitem").filter({ hasText: admin.email });
  await expect(entries.filter({ hasText: "管理者を追加" })).toHaveCount(1);
  await expect(
    entries.filter({ hasText: "自分のパスワードを変更" })
  ).toHaveCount(1);
  await expect(
    entries.filter({ hasText: "自分の2要素認証を有効化" })
  ).toHaveCount(1);
  expect(await page.content()).not.toContain(newPassword);
});

test("自分で設定し直した人と、ほかの管理者に2要素認証を外された人は、有効にし直すまでアカウントの画面のほかは使えない", async ({
  page,
  browser,
}, testInfo) => {
  const admin = uniqueAdmin(testInfo, "reset");
  const newPassword = "changed-password-e2e";

  await signInAsAdmin(page);
  await addAdmin(page, admin);

  const other = await openOtherPerson(browser);
  const p = other.page;
  await submitPassword(p, admin.email, admin.password);
  await expect(p).toHaveURL(/\/admin\/account\?notice=must_change_password/);
  await waitForHydration(p);
  await changePassword(p, admin.password, newPassword);
  const firstSecret = await enableTwoFactor(p, newPassword);

  // 端末を替える: いまの登録を消すと、新しい端末で設定し直すまで、ほかの画面は使えない。
  const reset = p
    .locator("details")
    .filter({ hasText: "端末を替える（設定し直す）" });
  await reset.getByText("端末を替える（設定し直す）").click();
  await reset.getByLabel("いまのパスワード").fill(newPassword);
  await reset
    .getByRole("button", { name: "いまの登録を消して、設定し直す" })
    .click();
  const dialog = p.getByRole("dialog");
  await expect(dialog).toContainText("2要素認証を設定し直しますか");
  await dialog.getByRole("button", { name: "設定し直す" }).click();
  await expect(p).toHaveURL(/notice=two_factor_disabled/);
  await expect(p.getByRole("status")).toContainText(
    "認証アプリの登録を消しました"
  );
  await expectOnlyAccountPage(p, "must_enable_two_factor");
  const secondSecret = await enableTwoFactor(p, newPassword);
  expect(secondSecret).not.toBe(firstSecret);
  await expectAllAdminPages(p);

  // ほかの管理者が「2要素認証を外す」と、その人のログインは切れる。
  await page.goto("/admin/users");
  await waitForHydration(page);
  await page
    .getByRole("button", {
      name: new RegExp(`^2要素認証を外す.*${admin.email}`),
    })
    .click();
  const resetDialog = page.getByRole("dialog");
  await expect(resetDialog).toContainText(
    `${admin.name}さんの2要素認証を外しますか`
  );
  await resetDialog.getByRole("button", { name: "2要素認証を外す" }).click();
  await expect(page).toHaveURL(/notice=admin_two_factor_reset/);

  await p.goto("/admin/bills");
  await expect(p).toHaveURL(/\/admin\/login$/);

  // パスワードだけでログインでき、アカウントの画面で設定し直すまで、ほかの画面は使えない。
  await submitPassword(p, admin.email, newPassword);
  await expect(p).toHaveURL(/\/admin\/account\?notice=must_enable_two_factor/);
  await expectOnlyAccountPage(p, "must_enable_two_factor");
  await enableTwoFactor(p, newPassword);
  await expectAllAdminPages(p);
  await other.close();

  await page.goto("/admin/audit-logs?target=admin");
  const entries = page.getByRole("listitem").filter({ hasText: admin.email });
  await expect(
    entries.filter({ hasText: "自分の2要素認証を解除" })
  ).toHaveCount(1);
  await expect(
    entries.filter({ hasText: "ほかの管理者の2要素認証を解除" })
  ).toHaveCount(1);
  await expect(
    entries.filter({ hasText: "自分の2要素認証を有効化" })
  ).toHaveCount(3);
});

test.describe(() => {
  // 停止した管理者のログインは、認証の API が 403 を返し、ブラウザがそれを console に出す。
  test.use({ allowedConsoleErrors: [/403/] });

  test("ほかの管理者を停止すると、ログインしていた画面がすぐ使えなくなり、ログインもできない", async ({
    page,
    browser,
  }, testInfo) => {
    const admin = uniqueAdmin(testInfo, "suspend");
    await signInAsAdmin(page);
    await addAdmin(page, admin);

    // 足した人がログインしておく（パスワードを変える前の、アカウントの画面まで）。
    const other = await openOtherPerson(browser, [/403/]);
    const p = other.page;
    await submitPassword(p, admin.email, admin.password);
    await expect(p).toHaveURL(/\/admin\/account/);

    // 停止は、確認の画面をはさむ。
    await page
      .getByRole("button", { name: new RegExp(`^停止する.*${admin.email}`) })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(`${admin.name}さんを停止しますか`);
    await expect(dialog.getByRole("button", { name: "やめる" })).toBeFocused();
    await checkAccessibility(page);
    await dialog.getByRole("button", { name: "停止する" }).click();
    await expect(page).toHaveURL(/notice=admin_suspended/);
    const row = page.getByRole("listitem").filter({ hasText: admin.email });
    await expect(row.getByText("停止中")).toBeVisible();

    // ログインしていた画面は、次に開いたときにログイン画面に移る（セッションが消えている）。
    await p.goto("/admin/account");
    await expect(p).toHaveURL(/\/admin\/login$/);

    // 停止された人は、正しいパスワードでもログインできない。
    await submitPassword(p, admin.email, admin.password);
    await expect(p.getByRole("alert")).toHaveText(/停止されています/);
    await expect(p).toHaveURL(/\/admin\/login$/);
    await other.close();

    // 再開すると、またログインできる。
    await page
      .getByRole("button", { name: new RegExp(`^再開する.*${admin.email}`) })
      .click();
    await expect(page).toHaveURL(/notice=admin_resumed/);
    const again = await openOtherPerson(browser);
    await submitPassword(again.page, admin.email, admin.password);
    await expect(again.page).toHaveURL(/\/admin\/account/);
    await again.close();

    await page.goto("/admin/audit-logs?target=admin");
    const entries = page.getByRole("listitem").filter({ hasText: admin.email });
    await expect(entries.filter({ hasText: "管理者を停止" })).toHaveCount(1);
    await expect(entries.filter({ hasText: "管理者を再開" })).toHaveCount(1);
  });
});

test("自分自身は停止できない（最後の1人の管理者も、自分を停止して0人にはできない）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/users");
  await waitForHydration(page);

  // 自分の行には、停止のボタンを出さない。
  const self = page
    .getByRole("listitem")
    .filter({ hasText: LOCAL_ADMIN.email });
  await expect(self.getByText("あなた")).toBeVisible();
  await expect(self.getByRole("button", { name: /停止する/ })).toHaveCount(0);

  // 画面を通さずに送っても、サーバーが断る。
  const session = await page.request.get("/api/auth/get-session");
  const { user } = (await session.json()) as { user: { id: string } };
  const origin = new URL(page.url()).origin;
  const response = await page.request.post("/admin/users?suspend", {
    form: { userId: user.id },
    headers: { origin },
  });
  expect(response.url()).toMatch(/notice=suspend_refused/);

  await page.goto("/admin/users");
  await expect(self.getByText("有効", { exact: true })).toBeVisible();
  await expect(self.getByText("停止中")).toHaveCount(0);
});

test("認証の API のうち、管理画面を通さずに使わせないものは、404 を返す", async ({
  page,
}) => {
  await signInAsAdmin(page);
  const origin = new URL(page.url()).origin;
  for (const path of [
    "/api/auth/admin/ban-user",
    "/api/auth/admin/create-user",
    "/api/auth/admin/set-role",
    "/api/auth/change-password",
    "/api/auth/update-user",
    "/api/auth/two-factor/enable",
    "/api/auth/two-factor/disable",
  ]) {
    const response = await page.request.post(path, {
      data: {},
      headers: { origin },
    });
    expect(response.status(), path).toBe(404);
  }

  // 利用者による登録も受け付けない。
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "登録できないはずの人",
      email: "e2e-sign-up@example.com",
      password: "sign-up-password-e2e",
    },
    headers: { origin },
  });
  expect(signUp.ok()).toBe(false);
});
