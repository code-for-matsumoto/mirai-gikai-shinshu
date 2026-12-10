import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { findRecentSmokeChecks } from "#src/features/smoke-check/server/repositories/smoke-check-repository.ts";

export type Props = InferProps<typeof loader>;

// 公開ページはエッジキャッシュに載せる。更新したときは、
// 管理画面の action から void/isr の revalidate でパージする。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  return {
    smokeChecks: await findRecentSmokeChecks(db),
    renderedAt: new Date().toISOString(),
  };
});

export const head = defineHead(() => {
  return { title: "準備中" };
});
