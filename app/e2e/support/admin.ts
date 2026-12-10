import type { Page } from "@playwright/test";
import { LOCAL_ADMIN as SEEDED_LOCAL_ADMIN } from "../../db/seed/local-admin-account.ts";
import { expect } from "./fixtures.ts";
import { waitForHydration } from "./page-checks.ts";
import { generateTotpCode } from "./totp.ts";

/**
 * ローカルの管理者。`db/seed.ts` が入れる、ローカル専用の固定値
 * （db/seed/local-admin-account.ts）。2要素認証を有効にしてある。
 */
export const LOCAL_ADMIN = SEEDED_LOCAL_ADMIN;

/**
 * ログイン画面の2段階め（認証アプリのコード）に、ローカルの管理者のコードを入れて確かめる。
 * パスワードを送ったあと、コードの欄が出ている画面で呼ぶ。
 */
export async function enterLocalAdminTotp(page: Page): Promise<void> {
  const codeInput = page.getByLabel("認証アプリのコード（6桁）");
  await expect(codeInput).toBeVisible();
  await codeInput.fill(generateTotpCode(LOCAL_ADMIN.totpSecret));
  await page.getByRole("button", { name: "確かめる" }).click();
}

/**
 * ログイン画面から、ローカルの管理者でログインする（パスワードと、認証アプリのコード）。
 * 管理画面が出て、画面の JavaScript が動き出すまで待つ。
 */
export async function signInAsAdmin(page: Page): Promise<void> {
  await page.goto("/admin/login");
  await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
  await page.getByLabel("パスワード").fill(LOCAL_ADMIN.password);
  // ボタンは、画面の JavaScript が動き出すまで押せない。押せるまで待ってから押す。
  await page.getByRole("button", { name: "ログイン" }).click();
  await enterLocalAdminTotp(page);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "管理画面" })
  ).toBeVisible();
  await waitForHydration(page);
}
