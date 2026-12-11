import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { AI_DRAFT_MODEL } from "../shared/types/ai-draft-values.ts";
import type { DraftPrompt } from "../shared/utils/build-draft-prompt.ts";
import { draftOutputSchema } from "../shared/utils/draft-output.ts";

/**
 * 解説の下書きを作る呼び出しの結果。
 * 失敗の reason は、こちらで決めた文とエラーの種類だけ（プロバイダのエラーの文言や、
 * プロンプト・モデルが返した本文を入れない）。失敗しても、使った量が分かれば返す（費用の記録のため）。
 */
export type DraftGeneration =
  | { ok: true; output: unknown; usage: AiUsage }
  | { ok: false; reason: string; usage: AiUsage | null };

/**
 * 下書きを作る関数。テストでは、LLM を呼ばないものに差し替える。
 * output は、決まった形（draftOutputSchema）のつもりのもの。形は呼び出し側で確かめる。
 */
export type ExplanationDraftGenerator = {
  modelId: AiModelId;
  generate: (prompt: DraftPrompt) => Promise<DraftGeneration>;
};

/** 出力の上限（推論の分を含む）。「くわしく」の本文と出典との対応が入る長さ。 */
const MAX_OUTPUT_TOKENS = 24_000;

/** エラーから、記録に残してよい失敗の文を作る。 */
export function describeGenerationError(error: unknown): string {
  if (NoObjectGeneratedError.isInstance(error)) {
    return error.finishReason === "length"
      ? "出力が長さの上限で途中で切れた"
      : "出力が決まった形になっていなかった";
  }
  if (APICallError.isInstance(error)) {
    return error.statusCode === undefined
      ? `LLM の呼び出しに失敗した（${error.name}）`
      : `LLM の呼び出しに失敗した（${error.name}、HTTP ${error.statusCode}）`;
  }
  return `LLM の呼び出しに失敗した（${error instanceof Error ? error.name : typeof error}）`;
}

export type ExplanationDraftGeneratorOptions = CreateProviderOptions & {
  /**
   * SDK の中でやり直す回数（既定は1回）。まとめて作らせるときは0にする（外への fetch の
   * 回数を、議案の数までに抑えるため。ai-draft-batch-values.ts の MAX_AI_DRAFT_BATCH_BILLS）。
   */
  maxRetries?: number;
};

/**
 * プロンプトの本文を、SDK に渡す形にする。sharedPrompt があれば、ユーザーのメッセージを
 * 2つの部分に分け、前の部分（会期の資料）の終わりに Anthropic のプロンプトキャッシュの区切りを
 * 付ける。区切りより前（ツール・指示・資料）が、次の議案の呼び出しで読み出される。
 * なければ、これまでどおり文字列で渡す。
 */
export function toPromptInput(prompt: DraftPrompt) {
  if (prompt.sharedPrompt === undefined) {
    return { prompt: prompt.prompt };
  }
  return {
    messages: [
      {
        role: "user" as const,
        content: [
          {
            type: "text" as const,
            text: prompt.sharedPrompt,
            providerOptions: {
              anthropic: { cacheControl: { type: "ephemeral" as const } },
            },
          },
          { type: "text" as const, text: prompt.prompt },
        ],
      },
    ],
  };
}

/**
 * AI Gateway を通して、Claude に下書きを作らせる。
 * - 構造化出力（Output.object）で、2つの解説と出典との対応を受け取る
 * - 推論は medium（下書きの質と、時間・費用の釣り合い）
 * - やり直しは SDK の中で1回まで（Workflow のステップはやり直さない。二重に費用がかからないように）
 */
export function createExplanationDraftGenerator(
  config: AiGatewayConfig,
  options: ExplanationDraftGeneratorOptions = {}
): ExplanationDraftGenerator {
  const modelId = AI_DRAFT_MODEL;
  const { maxRetries = 1, ...providerOptions } = options;
  return {
    modelId,
    generate: async (prompt) => {
      try {
        const result = await generateText({
          model: createLanguageModel(modelId, config, providerOptions),
          instructions: prompt.instructions,
          ...toPromptInput(prompt),
          output: Output.object({ schema: draftOutputSchema }),
          reasoning: "medium",
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          maxRetries,
        });
        return {
          ok: true,
          output: result.output,
          usage: toAiUsage(result.usage),
        };
      } catch (error) {
        return {
          ok: false,
          reason: describeGenerationError(error),
          usage:
            NoObjectGeneratedError.isInstance(error) && error.usage
              ? toAiUsage(error.usage)
              : null,
        };
      }
    },
  };
}
