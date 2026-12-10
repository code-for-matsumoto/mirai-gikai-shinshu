/**
 * AI の出力の評価（#35）の結果を2つ比べ、PR の本文に貼れる Markdown を表示する。
 * API は呼ばない。
 *
 *   pnpm ai:eval:compare <前の結果.json> <今回の結果.json>
 *   pnpm ai:eval:compare evals/baselines/explanation-draft.json evals/results/explanation-draft-20261211-134500.json
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  type EvalReport,
  evalReportSchema,
} from "#src/features/ai-evals/shared/types/eval-report.ts";
import { formatEvalComparisonMarkdown } from "#src/features/ai-evals/shared/utils/compare-eval-reports.ts";

async function readReport(path: string): Promise<EvalReport> {
  const parsed = evalReportSchema.safeParse(
    JSON.parse(await readFile(resolve(path), "utf8"))
  );
  if (!parsed.success) {
    console.error(`評価の結果の形が違う: ${path}`);
    process.exit(1);
  }
  return parsed.data;
}

const [previousPath, currentPath] = process.argv.slice(2);
if (!previousPath || !currentPath) {
  console.error(
    "使い方: pnpm ai:eval:compare <前の結果.json> <今回の結果.json>"
  );
  process.exit(1);
}
const previous = await readReport(previousPath);
const current = await readReport(currentPath);
console.log(formatEvalComparisonMarkdown(previous, current));
