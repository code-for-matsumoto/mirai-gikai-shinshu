import { z } from "zod";

/*
 * AI の出力の評価（#35）の結果の形。解説の下書きの評価（explanation-draft）のほか、
 * あとで AI チャット（#36）の評価を足すときも、同じ形で結果を残す
 * （Markdown の表・前の結果との比べ方を使い回すため）。
 *
 * 結果には、プロンプトとモデルが返した本文を入れない。入れるのは、点数・件数・
 * どの確認を落としたか（こちらで決めた文）・使った量・費用の目安まで。
 */

/**
 * 確かめる観点。Issue #35 の4つ（出典にないことを書いていないか・数字が合っているか・
 * 中立か・読みやすいか）と、ケースごとの「書いてあるべきこと」「書いてはいけないこと」、
 * 形（サイトが取り込める形か）。
 */
export const EVAL_ASPECTS = [
  "required",
  "prohibited",
  "faithfulness",
  "numbers",
  "neutrality",
  "readability",
  "format",
] as const;
export type EvalAspect = (typeof EVAL_ASPECTS)[number];

/**
 * ケースの状態。
 * - scored: 出力を確かめた（採点に失敗しても scored。judgeFailure に理由を残す）
 * - generation_failed: 生成の呼び出しが失敗した
 * - output_invalid: 出力が決まった形になっていなかった
 * - skipped: 費用の上限に達したので、呼ばなかった
 */
export const EVAL_CASE_STATUSES = [
  "scored",
  "generation_failed",
  "output_invalid",
  "skipped",
] as const;
export type EvalCaseStatus = (typeof EVAL_CASE_STATUSES)[number];

const usageSchema = z.object({
  inputTokens: z.number().nullable(),
  outputTokens: z.number().nullable(),
  cacheReadTokens: z.number().nullable(),
  cacheWriteTokens: z.number().nullable(),
  reasoningTokens: z.number().nullable(),
});

/** 確認1つの結果。description はこちらで決めた文（モデルの出力を入れない）。 */
export const evalCheckResultSchema = z.object({
  /** ケースの中で一意な名前（scope と組で）。前の結果と比べるときの鍵。 */
  id: z.string(),
  aspect: z.enum(EVAL_ASPECTS),
  /** どの部分の確認か（解説なら standard・detailed。全体なら null）。 */
  scope: z.string().nullable(),
  passed: z.boolean(),
  description: z.string(),
  /** 数えた値（違反の数・最長の長さなど）。なければ省く。 */
  value: z.number().optional(),
});
export type EvalCheckResult = z.infer<typeof evalCheckResultSchema>;

/** 採点（LLM）の点数。scores のキーは評価の種類ごとに決める。 */
export const evalJudgeScoresSchema = z.object({
  scope: z.string(),
  scores: z.record(z.string(), z.number()),
});
export type EvalJudgeScores = z.infer<typeof evalJudgeScoresSchema>;

export const evalCaseReportSchema = z.object({
  caseId: z.string(),
  /** ケースの説明（こちらで決めた文）。 */
  label: z.string(),
  /**
   * ケースの目印（SHA-256 の先頭12文字）。ケースの中身（入力と期待）と、そのケースで
   * 組み立てた呼び出しの本文から作る。ケースや本文の組み立て方が変わったかを見分ける。
   */
  fingerprint: z.string(),
  status: z.enum(EVAL_CASE_STATUSES),
  /** 失敗の理由（決まった文とエラーの種類だけ）。 */
  failure: z.string().nullable(),
  checks: z.array(evalCheckResultSchema),
  judge: z.array(evalJudgeScoresSchema).nullable(),
  judgeFailure: z.string().nullable(),
  usage: z.object({
    generation: usageSchema.nullable(),
    judge: usageSchema.nullable(),
  }),
  /** 費用の目安（100万分の1ドル）。単価がない・使った量が分からないときは null。 */
  costMicroUsd: z.object({
    generation: z.number().nullable(),
    judge: z.number().nullable(),
  }),
  durationMs: z.number(),
});
export type EvalCaseReport = z.infer<typeof evalCaseReportSchema>;

export const EVAL_REPORT_FORMAT_VERSION = 1;

export const evalReportSchema = z.object({
  formatVersion: z.literal(EVAL_REPORT_FORMAT_VERSION),
  /** 評価の種類（"explanation-draft" など）。 */
  suite: z.string(),
  /** 実行した時刻（ISO 8601）。 */
  createdAt: z.string(),
  models: z.object({
    generator: z.string(),
    judge: z.string().nullable(),
  }),
  /**
   * 何で評価したかの目印（SHA-256 の先頭12文字）。本文を残さずに、何が変わったかを
   * 見分けるため。
   * - prompt: 指示（system）。ケースごとの本文の組み立ては、ケースの目印に入る
   * - rubric: 採点の基準（採点しなければ null）
   * - cases: 流したケースの目印をまとめたもの
   */
  fingerprints: z.object({
    prompt: z.string(),
    rubric: z.string().nullable(),
    cases: z.string(),
  }),
  cases: z.array(evalCaseReportSchema),
});
export type EvalReport = z.infer<typeof evalReportSchema>;
