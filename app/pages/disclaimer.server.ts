import { definePolicyHead } from "#src/features/site-policies/server/define-policy-head.ts";
import { DISCLAIMER } from "#src/features/site-policies/shared/data/disclaimer.ts";

// 文面はコードに書いてあり、デプロイのたびに新しくなる。長めに持つ。
export const revalidate = 3600;

export const head = definePolicyHead(DISCLAIMER);
