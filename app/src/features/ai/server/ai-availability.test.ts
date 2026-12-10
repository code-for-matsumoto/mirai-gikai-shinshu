import { describe, expect, it } from "vitest";
import { checkAiAvailability } from "./ai-availability.ts";

describe("checkAiAvailability", () => {
  it("Gateway とプロバイダのキーがそろっていれば使える", () => {
    expect(
      checkAiAvailability(
        {
          CLOUDFLARE_AI_GATEWAY_ID: "gw",
          CLOUDFLARE_AI_GATEWAY_TOKEN: "token",
          ANTHROPIC_API_KEY: "key",
        },
        "claude-sonnet-5-5"
      )
    ).toEqual({ available: true });
  });

  it("足りない変数の名前を返す（空白だけの値も足りないとみなす）", () => {
    expect(
      checkAiAvailability(
        { CLOUDFLARE_AI_GATEWAY_ID: "gw", ANTHROPIC_API_KEY: " " },
        "claude-sonnet-5-5"
      )
    ).toEqual({
      available: false,
      missing: ["CLOUDFLARE_AI_GATEWAY_TOKEN", "ANTHROPIC_API_KEY"],
    });
  });

  it("OpenAI のモデルなら OpenAI のキーを見る", () => {
    expect(
      checkAiAvailability(
        {
          CLOUDFLARE_AI_GATEWAY_ID: "gw",
          CLOUDFLARE_AI_GATEWAY_TOKEN: "token",
          ANTHROPIC_API_KEY: "key",
        },
        "gpt-5.4"
      )
    ).toEqual({ available: false, missing: ["OPENAI_API_KEY"] });
  });
});
