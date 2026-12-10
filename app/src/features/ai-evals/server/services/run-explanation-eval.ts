import type { ExplanationDraftGenerator } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import { EXPLANATION_DRAFT_INSTRUCTIONS } from "#src/features/ai-drafts/shared/data/explanation-draft-prompt.ts";
import { buildExplanationDraftPrompt } from "#src/features/ai-drafts/shared/utils/build-draft-prompt.ts";
import { draftOutputSchema } from "#src/features/ai-drafts/shared/utils/draft-output.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { EXPLANATION_JUDGE_RUBRIC } from "../../shared/data/explanation-judge-rubric.ts";
import {
  EVAL_REPORT_FORMAT_VERSION,
  type EvalCaseReport,
  type EvalReport,
} from "../../shared/types/eval-report.ts";
import type { ExplanationEvalCase } from "../../shared/types/explanation-eval-case.ts";
import {
  buildExplanationJudgePrompt,
  checkJudgeOutput,
  judgeChecks,
  toJudgeScores,
} from "../../shared/utils/explanation-judge.ts";
import { fingerprint } from "../../shared/utils/fingerprint.ts";
import { scoreExplanationDraft } from "../../shared/utils/score-explanation-draft.ts";
import type { ExplanationDraftJudge } from "../explanation-draft-judge.ts";

/** 評価の種類の名前（結果の suite）。 */
export const EXPLANATION_EVAL_SUITE = "explanation-draft";

export type ExplanationEvalOptions = {
  generator: ExplanationDraftGenerator;
  /** null なら採点しない（機械で確かめる分だけ）。 */
  judge: ExplanationDraftJudge | null;
  /**
   * 費用の目安の上限（100万分の1ドル）。使った額がこれに達したら、残りのケースは
   * 呼ばずに skipped にする。null なら上限なし。ケースの途中では止めないので、
   * 最後のケースの分だけ上限を超えることがある。
   */
  maxCostMicroUsd: number | null;
  /** ケースが1つ終わるごとに呼ぶ（進み具合の表示）。 */
  onCaseDone?: (report: EvalCaseReport, index: number, total: number) => void;
  clock?: () => number;
  now?: () => Date;
};

function costOf(
  modelId: AiModelId,
  usage: Parameters<typeof estimateAiCostMicroUsd>[1] | null
): number | null {
  return usage ? estimateAiCostMicroUsd(modelId, usage) : null;
}

/** ケースの目印。ケースの中身と、そのケースで組み立てた呼び出しの本文から作る。 */
function caseFingerprint(evalCase: ExplanationEvalCase): Promise<string> {
  return fingerprint(
    JSON.stringify([
      evalCase,
      buildExplanationDraftPrompt(evalCase.bill, evalCase.sources).prompt,
    ])
  );
}

async function emptyReport(
  evalCase: ExplanationEvalCase,
  status: EvalCaseReport["status"],
  failure: string | null
): Promise<EvalCaseReport> {
  return {
    caseId: evalCase.id,
    label: evalCase.label,
    fingerprint: await caseFingerprint(evalCase),
    status,
    failure,
    checks: [],
    judge: null,
    judgeFailure: null,
    usage: { generation: null, judge: null },
    costMicroUsd: { generation: null, judge: null },
    durationMs: 0,
  };
}

/** ケース1つを評価する。下書きを作り、機械で確かめ、（judge があれば）採点する。 */
async function evaluateCase(
  evalCase: ExplanationEvalCase,
  options: ExplanationEvalOptions,
  clock: () => number
): Promise<EvalCaseReport> {
  const { generator, judge } = options;
  const startedAt = clock();
  const elapsed = () => Math.max(0, Math.round(clock() - startedAt));

  const generation = await generator.generate(
    buildExplanationDraftPrompt(evalCase.bill, evalCase.sources)
  );
  const report = await emptyReport(evalCase, "scored", null);
  report.usage.generation = generation.usage;
  report.costMicroUsd.generation = costOf(generator.modelId, generation.usage);
  if (!generation.ok) {
    return {
      ...report,
      status: "generation_failed",
      failure: generation.reason,
      durationMs: elapsed(),
    };
  }
  const parsed = draftOutputSchema.safeParse(generation.output);
  if (!parsed.success) {
    return {
      ...report,
      status: "output_invalid",
      failure: "出力が決まった形になっていなかった",
      durationMs: elapsed(),
    };
  }
  report.checks = scoreExplanationDraft(evalCase, parsed.data);

  if (judge) {
    const judged = await judge.judge(
      buildExplanationJudgePrompt(evalCase, parsed.data)
    );
    report.usage.judge = judged.usage;
    report.costMicroUsd.judge = costOf(judge.modelId, judged.usage);
    if (!judged.ok) {
      report.judgeFailure = judged.reason;
    } else {
      const checked = checkJudgeOutput(judged.output);
      if (checked.ok) {
        report.judge = toJudgeScores(checked.output);
        report.checks.push(...judgeChecks(checked.output));
      } else {
        report.judgeFailure = checked.reason;
      }
    }
  }
  report.durationMs = elapsed();
  return report;
}

function caseCost(report: EvalCaseReport): number {
  return (
    (report.costMicroUsd.generation ?? 0) + (report.costMicroUsd.judge ?? 0)
  );
}

/**
 * 解説の下書きの評価を、ケースを1つずつ順に流す（同時に呼ばない。費用の上限で止められるように）。
 * 結果には、プロンプトとモデルが返した本文を入れない。
 */
export async function runExplanationEval(
  cases: readonly ExplanationEvalCase[],
  options: ExplanationEvalOptions
): Promise<EvalReport> {
  const clock = options.clock ?? Date.now;
  const now = options.now ?? (() => new Date());
  const createdAt = now().toISOString();
  const reports: EvalCaseReport[] = [];
  let spent = 0;
  for (const [index, evalCase] of cases.entries()) {
    const report =
      options.maxCostMicroUsd !== null && spent >= options.maxCostMicroUsd
        ? await emptyReport(
            evalCase,
            "skipped",
            "費用の上限に達したので呼ばなかった"
          )
        : await evaluateCase(evalCase, options, clock);
    spent += caseCost(report);
    reports.push(report);
    options.onCaseDone?.(report, index, cases.length);
  }
  return {
    formatVersion: EVAL_REPORT_FORMAT_VERSION,
    suite: EXPLANATION_EVAL_SUITE,
    createdAt,
    models: {
      generator: options.generator.modelId,
      judge: options.judge?.modelId ?? null,
    },
    fingerprints: {
      // 指示（system）だけ。ケースごとの本文の組み立ては、ケースの目印に入る
      // （一部のケースだけを流しても、指示が同じなら同じ目印になるように）。
      prompt: await fingerprint(EXPLANATION_DRAFT_INSTRUCTIONS),
      rubric: options.judge
        ? await fingerprint(EXPLANATION_JUDGE_RUBRIC)
        : null,
      cases: await fingerprint(
        JSON.stringify(reports.map((report) => report.fingerprint))
      ),
    },
    cases: reports,
  };
}
