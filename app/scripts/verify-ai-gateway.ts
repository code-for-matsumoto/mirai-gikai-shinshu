/**
 * Cloudflare AI Gateway のネイティブ経路で、LLM のネイティブ機能が通るかを確かめる。
 *
 *   pnpm ai:verify            （app/.env を読む）
 *   pnpm ai:verify <項目> …   （項目を絞る。項目の名前は下の CHECKS のキー）
 *
 * 実際の API を呼ぶので、料金がかかる（全部で数円。いちばん安いモデルを使う）。
 * 項目ごとに「通った／通らなかった」と、根拠の数字（トークン数・チャンク数など）
 * だけを表示する。モデルが返した本文は表示しない（長さだけ）。
 * キーとトークンは表示しない。エラーの文言からも取り除く。
 */
import { generateText, type LanguageModelUsage, Output, streamText } from "ai";
import { z } from "zod";
import {
  type AiGatewayConfig,
  readAiGatewayConfig,
} from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  createAnthropicProvider,
  createLanguageModel,
  createOpenAIProvider,
} from "#src/features/ai/server/create-language-model.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";

const OPENAI_MODEL = "gpt-5.4-mini" satisfies AiModelId;
const ANTHROPIC_MODEL = "claude-haiku-5-5" satisfies AiModelId;

type Facts = Record<string, string | number | boolean | undefined>;
type CheckResult = { ok: boolean; facts: Facts };
type Check = {
  title: string;
  model: AiModelId;
  run: (config: AiGatewayConfig) => Promise<CheckResult>;
};

function usageFacts(usage: LanguageModelUsage): Facts {
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    reasoningTokens: usage.outputTokenDetails.reasoningTokens,
    cacheWriteTokens: usage.inputTokenDetails.cacheWriteTokens,
    cacheReadTokens: usage.inputTokenDetails.cacheReadTokens,
    totalTokens: usage.totalTokens,
  };
}

function hasUsage(usage: LanguageModelUsage): boolean {
  return (
    typeof usage.inputTokens === "number" &&
    usage.inputTokens > 0 &&
    typeof usage.outputTokens === "number" &&
    usage.outputTokens > 0
  );
}

/**
 * プロンプトキャッシュ用の長い前置き。キャッシュされる最小の長さ
 * （新しいモデルで 512〜4096 トークン）を確実に超えるように、4096 トークンを超える長さ（日本語で約 6000 トークン）にする。
 * 実行ごとに先頭を変え、前の実行のキャッシュを読まないようにする。
 */
function buildCachePrefix(runId: string): string {
  const lines = [`実行の識別子: ${runId}`];
  for (let index = 1; index <= 150; index += 1) {
    lines.push(
      `参考資料の項目 ${index}: この項目は、キャッシュの確認のための決まった文です。内容に意味はありません。`
    );
  }
  return lines.join("\n");
}

const cityObjectSchema = z.object({
  prefecture: z.string(),
  capital: z.string(),
});

const CHECKS = {
  "openai-web-search": {
    title: "OpenAI の Web 検索ツール（Responses API）",
    model: OPENAI_MODEL,
    run: async (config) => {
      const openai = createOpenAIProvider(config);
      const result = await generateText({
        model: openai(OPENAI_MODEL),
        prompt:
          "長野県議会の公式サイトの URL を、Web 検索で確かめて1行で答えてください。",
        tools: {
          web_search: openai.tools.webSearch({ searchContextSize: "low" }),
        },
        toolChoice: { type: "tool", toolName: "web_search" },
        reasoning: "low",
        maxOutputTokens: 2000,
        maxRetries: 0,
      });
      const webSearchCalls = result.toolCalls.filter(
        (call) => call.toolName === "web_search"
      ).length;
      return {
        ok: webSearchCalls > 0 && result.sources.length > 0,
        facts: {
          webSearchCalls,
          sources: result.sources.length,
          textLength: result.text.length,
          ...usageFacts(result.totalUsage),
        },
      };
    },
  },
  "anthropic-prompt-cache": {
    title: "Anthropic のプロンプトキャッシュ（書き込み → 読み出し）",
    model: ANTHROPIC_MODEL,
    run: async (config) => {
      const model = createLanguageModel(ANTHROPIC_MODEL, config);
      const prefix = buildCachePrefix(new Date().toISOString());
      const call = () =>
        generateText({
          model,
          // ai v7 では、system のメッセージは messages ではなく instructions に渡す。
          instructions: {
            role: "system",
            content: prefix,
            providerOptions: {
              anthropic: { cacheControl: { type: "ephemeral" } },
            },
          },
          prompt: "「はい」とだけ答えてください。",
          reasoning: "none",
          maxOutputTokens: 20,
          maxRetries: 0,
        });
      const first = await call();
      const second = await call();
      const written = first.usage.inputTokenDetails.cacheWriteTokens ?? 0;
      const read = second.usage.inputTokenDetails.cacheReadTokens ?? 0;
      return {
        ok: written > 0 && read > 0,
        facts: {
          firstCacheWriteTokens: first.usage.inputTokenDetails.cacheWriteTokens,
          firstCacheReadTokens: first.usage.inputTokenDetails.cacheReadTokens,
          firstInputTokens: first.usage.inputTokens,
          secondCacheWriteTokens:
            second.usage.inputTokenDetails.cacheWriteTokens,
          secondCacheReadTokens: second.usage.inputTokenDetails.cacheReadTokens,
          secondInputTokens: second.usage.inputTokens,
          secondNoCacheTokens: second.usage.inputTokenDetails.noCacheTokens,
        },
      };
    },
  },
  ...Object.fromEntries(
    ([OPENAI_MODEL, ANTHROPIC_MODEL] as const).map((modelId) => [
      `stream-${modelId}`,
      {
        title: "ストリーミング（streamText）",
        model: modelId,
        run: async (config: AiGatewayConfig): Promise<CheckResult> => {
          let streamError: unknown;
          const result = streamText({
            model: createLanguageModel(modelId, config),
            prompt:
              "1 から 30 までの数字を、半角のカンマで区切って1行で書いてください。",
            reasoning: modelId === OPENAI_MODEL ? "low" : "none",
            maxOutputTokens: 1000,
            maxRetries: 0,
            onError: ({ error }) => {
              streamError = error;
            },
          });
          let textChunks = 0;
          let textLength = 0;
          for await (const part of result.fullStream) {
            if (part.type === "text-delta") {
              textChunks += 1;
              textLength += part.text.length;
            }
          }
          if (streamError !== undefined) {
            throw streamError;
          }
          const usage = await result.totalUsage;
          return {
            ok: textChunks > 1 && hasUsage(usage),
            facts: { textChunks, textLength, ...usageFacts(usage) },
          };
        },
      } satisfies Check,
    ])
  ),
  ...Object.fromEntries(
    ([OPENAI_MODEL, ANTHROPIC_MODEL] as const).map((modelId) => [
      `usage-reasoning-${modelId}`,
      {
        title: "使用量の取得（推論トークンを含む）",
        model: modelId,
        run: async (config: AiGatewayConfig): Promise<CheckResult> => {
          const result = await generateText({
            model: createLanguageModel(modelId, config),
            prompt:
              "3 人が 1 列に並ぶ並び方は何通りありますか。考えてから、数字だけを答えてください。",
            reasoning: "medium",
            maxOutputTokens: 4000,
            maxRetries: 0,
          });
          const reasoningTokens =
            result.usage.outputTokenDetails.reasoningTokens;
          return {
            // 推論トークンが数値として取れれば通ったとする（0 でもよい）。
            ok: hasUsage(result.usage) && typeof reasoningTokens === "number",
            facts: {
              reasoningParts: result.reasoning.length,
              reasoningTextLength: result.reasoningText?.length ?? 0,
              textLength: result.text.length,
              ...usageFacts(result.usage),
            },
          };
        },
      } satisfies Check,
    ])
  ),
  ...Object.fromEntries(
    ([OPENAI_MODEL, ANTHROPIC_MODEL] as const).map((modelId) => [
      `structured-${modelId}`,
      {
        title: "構造化出力（Output.object）",
        model: modelId,
        run: async (config: AiGatewayConfig): Promise<CheckResult> => {
          const result = await generateText({
            model: createLanguageModel(modelId, config),
            output: Output.object({ schema: cityObjectSchema }),
            prompt: "長野県の県庁所在地を答えてください。",
            reasoning: modelId === OPENAI_MODEL ? "low" : "none",
            maxOutputTokens: 1000,
            maxRetries: 0,
          });
          const parsed = cityObjectSchema.safeParse(result.output);
          return {
            ok: parsed.success,
            facts: {
              keys: Object.keys(result.output).sort().join(","),
              ...usageFacts(result.usage),
            },
          };
        },
      } satisfies Check,
    ])
  ),
  "log-payload-marker": {
    title:
      "本文をログに残さない指定（目印の文字列を1回送る。ログは別に確かめる）",
    model: ANTHROPIC_MODEL,
    run: async (config) => {
      const sentAt = new Date().toISOString();
      const marker = `log-payload-check-${sentAt}`;
      const result = await generateText({
        model: createAnthropicProvider(config)(ANTHROPIC_MODEL),
        prompt: `次の文字列をそのまま返してください: ${marker}`,
        reasoning: "none",
        maxOutputTokens: 60,
        maxRetries: 0,
      });
      return {
        ok: hasUsage(result.usage),
        facts: { marker, sentAt, textLength: result.text.length },
      };
    },
  },
} satisfies Record<string, Check>;

type CheckName = keyof typeof CHECKS;

function isCheckName(value: string): value is CheckName {
  return Object.hasOwn(CHECKS, value);
}

/** 表示する文字列から、キーとトークンの値を取り除く。 */
function redact(text: string, secrets: string[]): string {
  return secrets.reduce(
    (current, secret) => current.split(secret).join("[redacted]"),
    text
  );
}

/**
 * エラーから、表示してよい情報だけを取り出す。
 * リクエストの本文とヘッダーは表示しない。応答の本文は、エラーの種類と
 * 文言の先頭だけにする。
 */
function describeError(error: unknown): Facts {
  if (!(error instanceof Error)) {
    return { error: typeof error };
  }
  const facts: Facts = { error: error.name };
  const record = error as Error & {
    statusCode?: number;
    responseBody?: string;
  };
  if (typeof record.statusCode === "number") {
    facts.statusCode = record.statusCode;
  }
  if (typeof record.responseBody === "string") {
    try {
      const body = JSON.parse(record.responseBody) as {
        error?: { type?: string; code?: string; message?: string };
      };
      facts.errorType = body.error?.type ?? body.error?.code;
      facts.errorMessage = body.error?.message?.slice(0, 200);
    } catch {
      facts.errorMessage = record.responseBody.slice(0, 200);
    }
  } else {
    facts.errorMessage = error.message.slice(0, 200);
  }
  return facts;
}

function formatFacts(facts: Facts): string {
  return Object.entries(facts)
    .map(([key, value]) => `${key}=${value === undefined ? "-" : value}`)
    .join(" ");
}

async function main(): Promise<void> {
  const requested = process.argv.slice(2);
  const unknown = requested.filter((name) => !isCheckName(name));
  if (unknown.length > 0) {
    console.error(`知らない項目: ${unknown.join(", ")}`);
    console.error(`項目: ${Object.keys(CHECKS).join(", ")}`);
    process.exit(1);
  }
  const names = (
    requested.length > 0 ? requested : Object.keys(CHECKS)
  ) as CheckName[];

  let config: AiGatewayConfig;
  try {
    config = readAiGatewayConfig(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
  const secrets = [
    config.gatewayToken,
    config.openaiApiKey,
    config.anthropicApiKey,
    config.anthropicWorkspaceId,
  ].filter((value): value is string => value !== undefined);

  let failed = 0;
  for (const name of names) {
    const check: Check = CHECKS[name];
    let line: string;
    try {
      const result = await check.run(config);
      if (!result.ok) {
        failed += 1;
      }
      line = `${result.ok ? "通った" : "通らなかった"} ${formatFacts(result.facts)}`;
    } catch (error) {
      failed += 1;
      line = `通らなかった ${formatFacts(describeError(error))}`;
    }
    console.log(redact(`[${name}] ${check.title}（${check.model}）`, secrets));
    console.log(redact(`  ${line}`, secrets));
  }
  process.exit(failed > 0 ? 1 : 0);
}

await main();
