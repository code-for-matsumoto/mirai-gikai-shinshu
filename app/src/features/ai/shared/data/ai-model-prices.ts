import type { AiModelId } from "../types/ai-model-values.ts";

/**
 * モデルの単価（米ドル、100万トークンあたり）。管理画面に出す「おおよその費用」に使う。
 * 請求の額そのものではない（為替・税・Gateway の料金は入れない）。正しい額は、
 * Cloudflare AI Gateway のダッシュボードと、各社のコンソールで見る。
 *
 * 出どころ: Anthropic の料金表（Claude API のドキュメントのモデルの一覧。2026-11-03 時点の
 * 内容を 2026-12-11 に確かめた）。
 * - cacheWrite は5分のキャッシュの書き込み（入力の単価の1.25倍）
 * - Claude Haiku 5.5 は、入力が10万トークンまでの単価（それより長いと上がる）
 * OpenAI のモデルは、まだ単価を確かめていないので入れていない（費用は「不明」と出る）。
 * 使うときに、OpenAI の料金表で確かめて足す。
 */
export type AiModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export const AI_MODEL_PRICES: Partial<Record<AiModelId, AiModelPrice>> = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
  },
  "claude-sonnet-5-5": {
    input: 2,
    output: 10,
    cacheRead: 0.1,
    cacheWrite: 2.5,
  },
  "claude-opus-5-5": {
    input: 4,
    output: 20,
    cacheRead: 0.2,
    cacheWrite: 5,
  },
};
