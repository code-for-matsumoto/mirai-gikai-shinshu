import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { createDb } from "void/db";
import type { Database } from "#src/lib/database.ts";

const MIGRATIONS_DIR = join(import.meta.dirname, "../../db/migrations");
const STATEMENT_BREAKPOINT = "--> statement-breakpoint";

export type TestDb = {
  db: Database;
  dispose: () => Promise<void>;
};

/**
 * repository のテスト用に、空のローカル D1 を作り、
 * db/migrations/ のマイグレーションをすべて適用して返す。
 * モックではなく、開発サーバーと同じ D1 の実装（Miniflare）で動く。
 * テストファイルごとに1つ作り、終わったら dispose を呼ぶ。
 */
export async function createTestDb(): Promise<TestDb> {
  const miniflare = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {}",
      d1Databases: ["DB"],
    })
  );
  const d1 = await miniflare.getD1Database("DB");

  const migrationFiles = readdirSync(MIGRATIONS_DIR)
    .filter((fileName) => fileName.endsWith(".sql"))
    .sort();
  for (const fileName of migrationFiles) {
    const statements = readFileSync(join(MIGRATIONS_DIR, fileName), "utf8")
      .split(STATEMENT_BREAKPOINT)
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);
    await d1.batch(statements.map((statement) => d1.prepare(statement)));
  }

  return {
    db: createDb(d1 as unknown as Parameters<typeof createDb>[0]),
    dispose: () => miniflare.dispose(),
  };
}
