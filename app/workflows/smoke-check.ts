import { db } from "void/db";
import { revalidate } from "void/isr";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { createSmokeCheck } from "#src/features/smoke-check/server/repositories/smoke-check-repository.ts";

/**
 * Workflows の疎通確認。
 * 開始を記録し、少し待ち、終了を記録して、公開ページのキャッシュを消す。
 * ステップの間で渡すのは小さな値だけにする（戻り値の上限は 1MiB）。
 */
export default defineWorkflow({
  params: z.object({
    note: z.string().min(1).max(200),
  }),
  async run({ payload }, step) {
    await step.do("開始を記録する", async () => {
      await createSmokeCheck(db, {
        source: "workflow",
        note: `開始: ${payload.note}`,
      });
    });

    await step.sleep("少し待つ", "3 seconds");

    await step.do("終了を記録する", async () => {
      await createSmokeCheck(db, {
        source: "workflow",
        note: `終了: ${payload.note}`,
      });
    });

    await step.do("公開ページのキャッシュを消す", async () => {
      await revalidate({ paths: ["/"] });
    });

    return { note: payload.note };
  },
});
