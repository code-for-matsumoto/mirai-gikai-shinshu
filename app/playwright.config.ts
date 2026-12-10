import { defineConfig, devices } from "@playwright/test";

/**
 * ブラウザでの通しのテスト（`pnpm test:e2e`）。テストは e2e/ の *.e2e.ts。
 *
 * ビルドしたもの（`vite preview`）を、作り直したローカルの DB で動かす。
 * 開発サーバー（`vite`）より本番に近く、画面の JavaScript が動き出す前後の
 * 違い（ハイドレーション）による不具合を見つけやすい。ビルドは数秒で済む。
 */
const isCI = Boolean(process.env.CI);
const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  // CI は遅い（2コア）。パスワードの確かめ（ハッシュの計算）のあとに出る、ログインの
  // 2段階めの欄が、既定の5秒では間に合わないことがあった。
  expect: { timeout: isCI ? 15_000 : 5_000 },
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [["github"], ["list"]] : [["list"]],
  outputDir: "./test-results",
  use: {
    baseURL,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    // 失敗したときだけ、トレースとスクリーンショットを test-results/ に残す。
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "pc",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        // 手元では入っている Chrome を使う。CI では chromium を入れて使う。
        channel: isCI ? undefined : "chrome",
      },
    },
    {
      // スマホの幅。画面の並びが変わるので、表示とアクセシビリティを見る。
      name: "mobile",
      testMatch: [
        "**/public-pages.e2e.ts",
        "**/accessibility.e2e.ts",
        "**/admin-accessibility.e2e.ts",
      ],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        channel: isCI ? undefined : "chrome",
      },
    },
  ],
  webServer: {
    // DB を作り直してから起動する。前の実行の状態に左右されないようにするため。
    // 初期データは、ローカル用（db/seed.ts）に管理画面のテスト用のデータを足したもの（e2e/support/seed.ts）。
    // ビルドを先にするのは、`void prepare` だけでは @auth-schema の解決が
    // 用意されず、新しく clone した直後の `void db seed` が失敗するため。
    command: [
      "node scripts/ensure-local-auth-secret.ts",
      "pnpm run build",
      "pnpm run db:seed --yes --file e2e/support/seed.ts",
      `pnpm run preview --port ${port} --strictPort`,
    ].join(" && "),
    url: `${baseURL}/api/health`,
    // 動いているサーバーを使い回すと DB が作り直されないので、毎回起動する。
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
