/**
 * AI の出力の評価（#35）を手元で流す。CI では走らせない（実際の API を呼び、料金がかかるため）。
 *
 *   pnpm ai:eval                          （すべてのケース。app/.env を読む）
 *   pnpm ai:eval --suite chat-answer      （AI チャットの答え（#36）。既定は explanation-draft）
 *   pnpm ai:eval --cases budget-supplementary,personnel-consent
 *   pnpm ai:eval --no-judge               （LLM の採点をしない。機械で確かめる分だけ）
 *   pnpm ai:eval --judge-model claude-opus-5-5
 *   pnpm ai:eval --max-cost-usd 0.5       （費用の目安がこれに達したら、残りのケースを呼ばない）
 *   pnpm ai:eval --update-baseline        （結果を、比べる基準（evals/baselines/）にする）
 *
 * - 結果は evals/results/ に、JSON（前の結果と比べる用）と Markdown（PR の本文に貼る用）で
 *   書く。evals/results/ はコミットしない。基準（evals/baselines/<評価の種類>.json）があれば、
 *   それと比べた Markdown も書いて表示する
 * - 結果と表示には、プロンプトとモデルが返した本文を入れない（点数・件数・落とした確認・
 *   トークン数・費用の目安だけ）。キーとトークンも表示しない
 * - 費用の目安は、1件あたり下書き（Claude Sonnet 5.5）が $0.03〜0.07、採点が $0.01 ほど。10件で $0.56（2026-12-11）
 * - AI チャットの答え（chat-answer）は、まだ流していない。単価からの見込みで、1件あたり
 *   答え（Claude Haiku 5.5）が $0.001 ほど、採点が $0.01〜0.02 ほど（9件で $0.2 に届かない）
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createExplanationDraftGenerator } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import {
  type AiGatewayConfig,
  readAiGatewayConfig,
} from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  AI_MODELS,
  type AiModelId,
} from "#src/features/ai/shared/types/ai-model-values.ts";
import {
  formatMicroUsd,
  MICRO_USD_PER_USD,
} from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  AI_EVAL_JUDGE_MODEL,
  createExplanationDraftJudge,
} from "#src/features/ai-evals/server/explanation-draft-judge.ts";
import {
  EXPLANATION_EVAL_SUITE,
  runExplanationEval,
} from "#src/features/ai-evals/server/services/run-explanation-eval.ts";
import { createChatAnswerJudge } from "#src/features/ai-evals/server/chat-answer-judge.ts";
import {
  CHAT_EVAL_SUITE,
  runChatEval,
} from "#src/features/ai-evals/server/services/run-chat-eval.ts";
import { CHAT_EVAL_CASES } from "#src/features/ai-evals/shared/data/chat-eval-cases.ts";
import { EXPLANATION_EVAL_CASES } from "#src/features/ai-evals/shared/data/explanation-eval-cases.ts";
import { createChatAnswerer } from "#src/features/bill-chat/server/chat-answerer.ts";
import {
  type EvalCaseReport,
  type EvalReport,
  evalReportSchema,
} from "#src/features/ai-evals/shared/types/eval-report.ts";
import { formatEvalComparisonMarkdown } from "#src/features/ai-evals/shared/utils/compare-eval-reports.ts";
import { EVAL_CASE_STATUS_LABELS } from "#src/features/ai-evals/shared/utils/eval-labels.ts";
import { formatEvalReportMarkdown } from "#src/features/ai-evals/shared/utils/eval-report-markdown.ts";
import { summarizeEvalCase } from "#src/features/ai-evals/shared/utils/eval-report-summary.ts";

const EVALS_DIR = new URL("../evals/", import.meta.url);
const RESULTS_DIR = new URL("results/", EVALS_DIR);
const BASELINES_DIR = new URL("baselines/", EVALS_DIR);

/** 費用の上限の既定（ドル）。すべてのケースを採点つきで流して収まる額。 */
const DEFAULT_MAX_COST_USD = 1.5;

type SuiteOptions = {
  caseIds: string[] | null;
  judgeModel: AiModelId | null;
  maxCostMicroUsd: number | null;
  onCaseDone: (report: EvalCaseReport, index: number, total: number) => void;
};

/**
 * 評価の種類。足すときは、ここに1つ足す（ケース・生成・採点を作り、同じ EvalReport の形で返す）。
 */
type Suite = {
  caseIds: string[];
  run: (config: AiGatewayConfig, options: SuiteOptions) => Promise<EvalReport>;
};

const SUITES: Record<string, Suite> = {
  [EXPLANATION_EVAL_SUITE]: {
    caseIds: EXPLANATION_EVAL_CASES.map((evalCase) => evalCase.id),
    run: (config, options) =>
      runExplanationEval(
        options.caseIds === null
          ? EXPLANATION_EVAL_CASES
          : EXPLANATION_EVAL_CASES.filter((evalCase) =>
              options.caseIds?.includes(evalCase.id)
            ),
        {
          generator: createExplanationDraftGenerator(config),
          judge:
            options.judgeModel === null
              ? null
              : createExplanationDraftJudge(config, options.judgeModel),
          maxCostMicroUsd: options.maxCostMicroUsd,
          onCaseDone: options.onCaseDone,
        }
      ),
  },
  [CHAT_EVAL_SUITE]: {
    caseIds: CHAT_EVAL_CASES.map((evalCase) => evalCase.id),
    run: (config, options) =>
      runChatEval(
        options.caseIds === null
          ? CHAT_EVAL_CASES
          : CHAT_EVAL_CASES.filter((evalCase) =>
              options.caseIds?.includes(evalCase.id)
            ),
        {
          answerer: createChatAnswerer(config),
          judge:
            options.judgeModel === null
              ? null
              : createChatAnswerJudge(config, options.judgeModel),
          maxCostMicroUsd: options.maxCostMicroUsd,
          onCaseDone: options.onCaseDone,
        }
      ),
  },
};

function isAiModelId(value: string): value is AiModelId {
  return AI_MODELS.some((model) => model.id === value);
}

/** 結果のファイルの名前に使う、日本時間の時刻（20261211-134500）。 */
function timestampForFile(date: Date): string {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString();
  return `${jst.slice(0, 10).replace(/-/g, "")}-${jst.slice(11, 19).replace(/:/g, "")}`;
}

async function readBaseline(url: URL): Promise<EvalReport | null> {
  let text: string;
  try {
    text = await readFile(url, "utf8");
  } catch {
    return null;
  }
  const parsed = evalReportSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    console.error("基準の結果の形が違うので、比べない");
    return null;
  }
  return parsed.data;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      suite: { type: "string", default: EXPLANATION_EVAL_SUITE },
      cases: { type: "string" },
      "no-judge": { type: "boolean", default: false },
      "judge-model": { type: "string", default: AI_EVAL_JUDGE_MODEL },
      "max-cost-usd": {
        type: "string",
        default: String(DEFAULT_MAX_COST_USD),
      },
      "update-baseline": { type: "boolean", default: false },
    },
  });
  const suiteName = values.suite;
  const suite = SUITES[suiteName];
  if (!suite) {
    fail(
      `知らない評価の種類: ${suiteName}（${Object.keys(SUITES).join(", ")}）`
    );
  }
  const caseIds = values.cases
    ? values.cases.split(",").map((id) => id.trim())
    : null;
  const unknownCases = (caseIds ?? []).filter(
    (id) => !suite.caseIds.includes(id)
  );
  if (unknownCases.length > 0) {
    fail(
      `知らないケース: ${unknownCases.join(", ")}\nケース: ${suite.caseIds.join(", ")}`
    );
  }
  const judgeModel = values["judge-model"];
  if (!isAiModelId(judgeModel)) {
    fail(
      `使えないモデル: ${judgeModel}（${AI_MODELS.map((model) => model.id).join(", ")}）`
    );
  }
  const maxCostUsd = Number(values["max-cost-usd"]);
  if (!Number.isFinite(maxCostUsd) || maxCostUsd <= 0) {
    fail("--max-cost-usd には正の数を書く");
  }
  if (values["update-baseline"] && caseIds !== null) {
    fail("--update-baseline は、すべてのケースを流すときだけ使える");
  }

  let config: AiGatewayConfig;
  try {
    config = readAiGatewayConfig(process.env);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }

  console.log(
    `評価: ${suiteName}（${caseIds?.length ?? suite.caseIds.length}件、費用の上限の目安 $${maxCostUsd}）`
  );
  const report = await suite.run(config, {
    caseIds,
    judgeModel: values["no-judge"] ? null : judgeModel,
    maxCostMicroUsd: Math.round(maxCostUsd * MICRO_USD_PER_USD),
    onCaseDone: (caseReport, index, total) => {
      const summary = summarizeEvalCase(caseReport);
      const tokens = [caseReport.usage.generation, caseReport.usage.judge]
        .map(
          (usage) =>
            `${usage?.inputTokens ?? "-"}/${usage?.outputTokens ?? "-"}`
        )
        .join(" ");
      const extra = [caseReport.failure, caseReport.judgeFailure]
        .filter(Boolean)
        .join("・");
      console.log(
        `[${index + 1}/${total}] ${caseReport.caseId} ${EVAL_CASE_STATUS_LABELS[caseReport.status]} 確認 ${summary.checks.passed}/${summary.checks.total} トークン（入力/出力。生成 採点） ${tokens} ${formatMicroUsd(summary.costMicroUsd)} ${Math.round(caseReport.durationMs / 1000)}秒${extra ? ` ${extra}` : ""}`
      );
    },
  });

  await mkdir(RESULTS_DIR, { recursive: true });
  const base = `${suiteName}-${timestampForFile(new Date(report.createdAt))}`;
  const jsonUrl = new URL(`${base}.json`, RESULTS_DIR);
  const markdownUrl = new URL(`${base}.md`, RESULTS_DIR);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  const markdown = formatEvalReportMarkdown(report);
  await writeFile(jsonUrl, json);
  await writeFile(markdownUrl, markdown);
  console.log("");
  console.log(markdown);

  const baselineUrl = new URL(`${suiteName}.json`, BASELINES_DIR);
  const baseline = await readBaseline(baselineUrl);
  if (baseline) {
    const comparison = formatEvalComparisonMarkdown(baseline, report);
    const comparisonUrl = new URL(`${base}.compare.md`, RESULTS_DIR);
    await writeFile(comparisonUrl, comparison);
    console.log(comparison);
    console.log(`比べた結果: ${comparisonUrl.pathname}`);
  } else {
    console.log("比べる基準（evals/baselines/）がまだないので、比べなかった");
  }
  console.log(`結果: ${jsonUrl.pathname}`);
  console.log(`結果（Markdown）: ${markdownUrl.pathname}`);
  if (values["update-baseline"]) {
    await mkdir(BASELINES_DIR, { recursive: true });
    await writeFile(baselineUrl, json);
    console.log(`基準を更新した: ${baselineUrl.pathname}`);
  }
}

try {
  await main();
} catch (error) {
  // 文言には、プロンプトや応答の本文が入ることがあるので、エラーの種類だけを出す。
  console.error(
    `評価が途中で止まった（${error instanceof Error ? error.name : typeof error}）`
  );
  process.exit(1);
}
