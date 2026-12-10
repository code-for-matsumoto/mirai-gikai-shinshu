import { definePolicyHead } from "#src/features/site-policies/server/define-policy-head.ts";
import { PRIVACY_POLICY } from "#src/features/site-policies/shared/data/privacy-policy.ts";

// 文面はコードに書いてあり、デプロイのたびに新しくなる。長めに持つ。
export const revalidate = 3600;

export const head = definePolicyHead(PRIVACY_POLICY);
