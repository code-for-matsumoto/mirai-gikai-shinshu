import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import type { DeployTarget } from "#src/lib/deploy-target.ts";

const APP_DIR = join(import.meta.dirname, "..");
/** Void が読み書きする、リソースの ID の記録。コミットしない。 */
const ACTIVE_LOCK = join(APP_DIR, "void.lock.json");

function targetLockPath(target: DeployTarget): string {
  return join(APP_DIR, "deploy", `${target}.lock.json`);
}

function sameContent(a: string, b: string): boolean {
  return readFileSync(a, "utf8") === readFileSync(b, "utf8");
}

/** 記録のうち、リソースの名前と ID の部分。 */
function readResolved(path: string): string {
  return JSON.stringify(JSON.parse(readFileSync(path, "utf8")).resolved);
}

/**
 * デプロイ先を決めて、コマンドを実行する。終了コードを返す。
 *
 * Void は、作ったリソース（D1 など）の ID を void.lock.json に1組だけ記録する。
 * そのままだと、Worker の名前だけを変えたときに、本番の Worker が
 * ステージングの DB につながる。そこで、記録をデプロイ先ごとに
 * deploy/<デプロイ先>.lock.json に分けて持ち、実行の間だけ void.lock.json に置く。
 */
export function runWithTarget(
  target: DeployTarget,
  command: string,
  args: string[]
): number {
  const targetLock = targetLockPath(target);
  const hasTargetLock = existsSync(targetLock);

  if (
    existsSync(ACTIVE_LOCK) &&
    !(hasTargetLock && sameContent(ACTIVE_LOCK, targetLock))
  ) {
    console.error(
      [
        "void.lock.json が残っています。前の実行が途中で止まった可能性があります。",
        "中身（name と ID）がどのデプロイ先のものかを確かめ、",
        "必要なら deploy/<デプロイ先>.lock.json に移してから、void.lock.json を消してください。",
      ].join("\n")
    );
    return 1;
  }

  if (hasTargetLock) {
    copyFileSync(targetLock, ACTIVE_LOCK);
  } else if (process.env.CI) {
    console.error(
      [
        `deploy/${target}.lock.json がありません。`,
        "最初のデプロイは手元で行い、できたファイルをコミットしてください。",
      ].join("\n")
    );
    return 1;
  }

  try {
    const result = spawnSync(command, args, {
      cwd: APP_DIR,
      stdio: "inherit",
      env: {
        ...process.env,
        DEPLOY_TARGET: target,
        PATH: [join(APP_DIR, "node_modules", ".bin"), process.env.PATH].join(
          delimiter
        ),
      },
    });
    if (result.error) {
      console.error(result.error.message);
      return 1;
    }
    // CI は、書き換わった記録をコミットできない。そのまま次のデプロイに進むと、
    // 同じリソースをもう一度作ってしまうので、ここで止めて ID を残す。
    if (
      process.env.CI &&
      existsSync(ACTIVE_LOCK) &&
      readResolved(ACTIVE_LOCK) !== readResolved(targetLock)
    ) {
      console.error(
        [
          `CI の中でリソースの記録が変わりました。次の内容を deploy/${target}.lock.json としてコミットしてください。`,
          readFileSync(ACTIVE_LOCK, "utf8"),
        ].join("\n")
      );
      return 1;
    }
    return result.status ?? 1;
  } finally {
    if (existsSync(ACTIVE_LOCK)) {
      if (!process.env.CI) {
        mkdirSync(join(APP_DIR, "deploy"), { recursive: true });
        copyFileSync(ACTIVE_LOCK, targetLock);
      }
      rmSync(ACTIVE_LOCK);
    }
  }
}
