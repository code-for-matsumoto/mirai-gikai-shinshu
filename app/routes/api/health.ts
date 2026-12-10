import { defineHandler } from "void";
import { db } from "void/db";
import { pingDatabase } from "#src/features/health/server/repositories/database-health-repository.ts";

/**
 * 動いているかの確認。Worker が応答し、DB に届けば 200 と `{ "ok": true }` を返す。
 * DB に届かなければ 503 と `{ "ok": false }`。外からの監視に使えるよう、
 * 応答には内部の情報（エラーの内容・テーブル・件数）を出さない。
 * `/api` の下は Void がキャッシュしないが、途中のキャッシュにも残さないよう no-store を付ける。
 */
export const GET = defineHandler(async (c) => {
  c.header("Cache-Control", "no-store");
  try {
    await pingDatabase(db);
  } catch (error) {
    // 原因を調べるため、エラーの種類だけをログに出す（本文は出さない）。
    console.error(
      "health: DB に届かなかった",
      error instanceof Error ? error.name : typeof error
    );
    return c.json({ ok: false }, 503);
  }
  return c.json({ ok: true });
});
