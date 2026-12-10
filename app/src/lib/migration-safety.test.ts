import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Void は、消す操作の入ったマイグレーションに `-- void:allow-destructive` の行が
 * ないと、デプロイを止める（手元のテストと通しのテストでは止まらない）。
 * マージのあとのデプロイで初めて気づくことがないよう、同じ決まりをここで確かめる。
 * 見つける形は、Void 1.13 の決まり（void の src/migrations/validate.ts）に合わせてある。
 */

const MIGRATIONS_DIR = join(import.meta.dirname, "../../db/migrations");
const PRAGMA = "-- void:allow-destructive";

const DESTRUCTIVE_PATTERNS = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+VIEW\b/i,
  /\bDROP\s+INDEX\b/i,
  /\bDROP\s+TRIGGER\b/i,
  /\bALTER\s+TABLE\b[\s\S]*\bDROP\s+COLUMN\b/i,
  /\bALTER\s+TABLE\b[\s\S]*\bRENAME\b[\s\S]*\bTO\b/i,
];

function statementsOf(sql: string): string[] {
  return sql
    .split("--> statement-breakpoint")
    .map((statement) =>
      statement
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter((statement) => statement !== "");
}

function isUnboundedWrite(statement: string): boolean {
  if (/^(?:CREATE|ALTER)\s/i.test(statement)) {
    return false;
  }
  const writes =
    /\bDELETE\s+FROM\b/i.test(statement) ||
    /\bUPDATE\b[\s\S]*\bSET\b/i.test(statement);
  return writes && !/\bWHERE\b/i.test(statement);
}

function isDestructiveMigration(sql: string): boolean {
  return statementsOf(sql).some(
    (statement) =>
      DESTRUCTIVE_PATTERNS.some((pattern) => pattern.test(statement)) ||
      isUnboundedWrite(statement)
  );
}

function hasPragma(sql: string): boolean {
  return sql.split("\n").some((line) => line.trim() === PRAGMA);
}

describe("isDestructiveMigration", () => {
  it("テーブルを足すだけなら、消す操作ではない", () => {
    expect(
      isDestructiveMigration(
        "CREATE TABLE `a` (`id` integer);\n--> statement-breakpoint\nALTER TABLE `a` ADD `b` text;"
      )
    ).toBe(false);
  });

  it("テーブルの作り直し（DROP TABLE と名前の変更）は、消す操作", () => {
    expect(
      isDestructiveMigration(
        "CREATE TABLE `__new_a` (`id` integer);\n--> statement-breakpoint\nDROP TABLE `a`;\n--> statement-breakpoint\nALTER TABLE `__new_a` RENAME TO `a`;"
      )
    ).toBe(true);
  });

  it("WHERE のない DELETE と UPDATE は、消す操作", () => {
    expect(isDestructiveMigration("DELETE FROM `a`;")).toBe(true);
    expect(isDestructiveMigration("UPDATE `a` SET `b` = 1;")).toBe(true);
    expect(
      isDestructiveMigration("UPDATE `a` SET `b` = 1 WHERE `id` = 2;")
    ).toBe(false);
  });
});

describe("db/migrations", () => {
  const files = readdirSync(MIGRATIONS_DIR).filter((name) =>
    name.endsWith(".sql")
  );

  it("マイグレーションがある", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(
    files
  )("%s: 消す操作があるなら、-- void:allow-destructive の行がある", (name) => {
    const sql = readFileSync(join(MIGRATIONS_DIR, name), "utf8");
    if (isDestructiveMigration(sql)) {
      expect(
        hasPragma(sql),
        `${name} に消す操作がある。SQL を読んで、行を失わないことを確かめてから、先頭に「${PRAGMA}」の行を足す（AGENTS.md の「Void を使うときの注意」）`
      ).toBe(true);
    }
  });
});
