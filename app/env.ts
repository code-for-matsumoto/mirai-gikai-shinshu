import { defineEnv, string } from "void/env";

/**
 * サーバーで読む環境変数。ローカルは app/.env、デプロイ先は Worker の secret
 * （`node scripts/with-target.ts <デプロイ先> void secret put <名前>`）に置く。
 * 値は書かない。名前は src/features/ai/server/ai-gateway-settings.ts の
 * AI_ENV_NAMES と合わせる。
 *
 * LLM を使う機能をデプロイするまでは、secret がなくてもデプロイできるように
 * optional にしてある。足りないときは、呼び出す時点で変数の名前つきのエラーになる。
 */
export default defineEnv({
  // Cloudflare AI Gateway の ID と、認証（cf-aig-authorization）のトークン。
  CLOUDFLARE_AI_GATEWAY_ID: string().optional(),
  CLOUDFLARE_AI_GATEWAY_TOKEN: string().optional(),
  OPENAI_API_KEY: string().optional(),
  ANTHROPIC_API_KEY: string().optional(),
  // Anthropic のキーがワークスペースに結びついていない種類のときに要る。
  ANTHROPIC_WORKSPACE_ID: string().optional(),
});
