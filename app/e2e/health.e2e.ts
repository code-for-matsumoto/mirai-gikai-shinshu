import { expect, test } from "./support/fixtures.ts";

// 外からの監視に使う /api/health。DB（D1 のバインディング）まで届くことを、
// ビルドしたもので確かめる。中身は { ok: true } だけで、内部の情報を出さない。
test("/api/health は、DB に届けば 200 と ok を返し、キャッシュさせない", async ({
  request,
}) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(response.headers()["set-cookie"]).toBeUndefined();
});
