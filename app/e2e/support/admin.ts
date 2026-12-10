import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { waitForHydration } from "./page-checks.ts";

/**
 * ローカルの管理者。`db/seed.ts` が入れる、ローカル専用の固定値と同じもの。
 * seed の値を変えたら、ここも合わせる。
 */
export const LOCAL_ADMIN = {
  name: "ローカル管理者",
  email: "admin@example.com",
  password: "local-admin-password",
};

/**
 * ログイン画面から、ローカルの管理者でログインする。
 * 管理画面が出て、画面の JavaScript が動き出すまで待つ。
 */
export async function signInAsAdmin(page: Page): Promise<void> {
  await page.goto("/admin/login");
  await page.getByLabel("メールアドレス").fill(LOCAL_ADMIN.email);
  await page.getByLabel("パスワード").fill(LOCAL_ADMIN.password);
  // ボタンは、画面の JavaScript が動き出すまで押せない。押せるまで待ってから押す。
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "管理画面" })
  ).toBeVisible();
  await waitForHydration(page);
}
