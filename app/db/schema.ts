import { sql } from "void/db";
import { integer, sqliteTable, text } from "void/schema-d1";

/**
 * 土台の疎通確認用のテーブル。
 * 管理画面と Workflow から書き込み、公開ページで読む。
 * 実データのテーブルを入れたら削除する。
 */
export const smokeChecks = sqliteTable("smoke_checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source", { enum: ["admin", "workflow", "seed"] }).notNull(),
  note: text("note").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
});
