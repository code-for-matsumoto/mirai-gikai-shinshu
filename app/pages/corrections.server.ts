import { defineHandler, type InferProps } from "void";
import { db } from "void/db";
import { findCorrections } from "#src/features/corrections/server/repositories/correction-repository.ts";
import { definePolicyHead } from "#src/features/site-policies/server/define-policy-head.ts";
import { CORRECTIONS_POLICY } from "#src/features/site-policies/shared/data/corrections-policy.ts";

export type Props = InferProps<typeof loader>;

// 訂正の記録は、管理画面から足す（DB）。足したときに revalidate({ paths }) で消す。
// ほかの拠点に古いページが残るのは、5分まで。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  return { corrections: await findCorrections(db) };
});

export const head = definePolicyHead(CORRECTIONS_POLICY);
