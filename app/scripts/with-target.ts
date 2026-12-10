/**
 * デプロイ先を決めて、Void のコマンドを実行する。
 *
 *   node scripts/with-target.ts <staging|production> <コマンド> [引数...]
 *   例: node scripts/with-target.ts staging void secret list
 *
 * デプロイは pnpm deploy:staging・pnpm deploy:production を使う。
 */
import { DEPLOY_TARGETS, isDeployTarget } from "#src/lib/deploy-target.ts";
import { runWithTarget } from "./run-with-target.ts";

const [target, command, ...args] = process.argv.slice(2);

if (target === undefined || !isDeployTarget(target) || command === undefined) {
  console.error(
    `使い方: node scripts/with-target.ts <${DEPLOY_TARGETS.join("|")}> <コマンド> [引数...]`
  );
  process.exit(1);
}

process.exit(runWithTarget(target, command, args));
