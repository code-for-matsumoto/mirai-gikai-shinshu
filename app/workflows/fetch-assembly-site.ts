import { db } from "void/db";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { FETCH_INTERVAL } from "#src/features/assembly-site/server/assembly-site-settings.ts";
import { runAssemblySiteImport } from "#src/features/assembly-site/server/services/run-assembly-site-import.ts";
import { createSiteFetcher } from "#src/features/assembly-site/server/services/site-fetcher.ts";

/**
 * 県議会サイトから会期と議案を取り込む。1ステップで1ページを読み、
 * ステップの間をあける。ステップの間で渡すのは URL や ID などの小さな値だけ。
 * 取り込んだ議案は下書きか「変更の候補」になり、自動では公開しない。
 * terms を渡すと、その会期だけを読む（過去の会期を1回だけ取り込むとき）。
 */
export default defineWorkflow({
  params: z.object({
    trigger: z.enum(["cron", "admin"]),
    terms: z
      .array(
        z.object({
          kind: z.enum(["regular", "extraordinary"]),
          year: z.number().int().min(1989).max(9999),
          month: z.number().int().min(1).max(12),
        })
      )
      .min(1)
      .max(4)
      .optional(),
  }),
  async run({ payload }, step) {
    const deps = { db, fetchPage: createSiteFetcher() };
    return runAssemblySiteImport(
      deps,
      {
        // 戻り値は JSON にできる値だけ（null・配列・オブジェクト・真偽値）。
        step: (name, run) =>
          step.do(name, run as () => Promise<never>) as Promise<never>,
        pause: (name) => step.sleep(name, FETCH_INTERVAL),
      },
      { terms: payload.terms }
    );
  },
});
