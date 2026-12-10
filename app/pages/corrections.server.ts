import { definePolicyHead } from "#src/features/site-policies/server/define-policy-head.ts";
import { CORRECTIONS_POLICY } from "#src/features/site-policies/shared/data/corrections-policy.ts";

// 訂正の記録はコードに書いてあり、デプロイのたびに新しくなる。長めに持つ。
export const revalidate = 3600;

export const head = definePolicyHead(CORRECTIONS_POLICY);
