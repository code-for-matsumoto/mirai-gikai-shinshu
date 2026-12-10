/**
 * 管理者を1人作る。
 *
 *   node scripts/create-admin.ts --target <local|staging|production> \
 *     --email <メールアドレス> --name <表示名>
 *
 * パスワードは、実行したあとに聞く（画面には出ない）。
 * まだ管理者がいない DB には画面から管理者を作れないので、最初の1人をこれで作る。
 * 2人目からは、管理者としてログインして、管理画面の「管理者」（/admin/users）で作る。
 * 全員がログインできなくなったときの復旧にも使う（docs/shinshu/recovery-procedure.md）。
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { hashPassword } from "better-auth/crypto";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "#src/features/auth/shared/utils/auth-settings.ts";
import { buildCreateAdminStatements } from "#src/features/auth/shared/utils/create-admin-statements.ts";
import { DEPLOY_TARGETS, isDeployTarget } from "#src/lib/deploy-target.ts";
import { runWithTarget } from "./run-with-target.ts";

const APP_DIR = join(import.meta.dirname, "..");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** 入力した文字を画面に出さずに、1行読む。 */
function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");

    let value = "";
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          // Ctrl+C
          process.stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(130);
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
        } else {
          value += char;
        }
      }
    };
    process.stdin.on("data", onData);
  });
}

async function readPipedInput(): Promise<string> {
  let value = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    value += chunk;
  }
  return value.replace(/\r?\n$/, "");
}

async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    return readPipedInput();
  }
  const password = await promptHidden("パスワード: ");
  const confirmation = await promptHidden("パスワード（もう一度）: ");
  if (password !== confirmation) {
    fail("2回の入力が一致しません。");
  }
  return password;
}

const { values } = parseArgs({
  options: {
    target: { type: "string" },
    email: { type: "string" },
    name: { type: "string" },
  },
});
const { target, email, name } = values;

if (
  target === undefined ||
  !(target === "local" || isDeployTarget(target)) ||
  !email?.includes("@") ||
  !name
) {
  fail(
    `使い方: node scripts/create-admin.ts --target <local|${DEPLOY_TARGETS.join("|")}> --email <メールアドレス> --name <表示名>`
  );
}

const password = await readPassword();
if (
  password.length < MIN_PASSWORD_LENGTH ||
  password.length > MAX_PASSWORD_LENGTH
) {
  fail(
    `パスワードは ${MIN_PASSWORD_LENGTH} 文字以上、${MAX_PASSWORD_LENGTH} 文字以下にしてください。`
  );
}

const statements = buildCreateAdminStatements({
  userId: randomUUID(),
  accountId: randomUUID(),
  name,
  email,
  passwordHash: await hashPassword(password),
  now: Date.now(),
});

// SQL に入るのはハッシュだけ。それでも、実行が済んだらファイルを消す。
const workDir = mkdtempSync(join(tmpdir(), "create-admin-"));
const sqlFile = join(workDir, "create-admin.sql");
writeFileSync(sqlFile, `${statements.join(";\n")};\n`, { mode: 0o600 });

let status: number;
try {
  if (target === "local") {
    const result = spawnSync(
      join(APP_DIR, "node_modules", ".bin", "void"),
      ["db", "execute", "--file", sqlFile],
      { cwd: APP_DIR, stdio: "inherit" }
    );
    status = result.status ?? 1;
  } else {
    status = runWithTarget(target, "void", [
      "db",
      "execute",
      "--remote",
      "--file",
      sqlFile,
      "--yes",
    ]);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

if (status !== 0) {
  fail(
    "管理者を作れませんでした。同じメールアドレスの人がすでにいないか確かめてください。"
  );
}
console.log(`管理者を作りました（${target}）: ${email.toLowerCase()}`);
