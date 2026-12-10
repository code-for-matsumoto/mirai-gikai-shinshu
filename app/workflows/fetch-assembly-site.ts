import { db } from "void/db";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { FETCH_INTERVAL } from "#src/features/assembly-site/server/assembly-site-settings.ts";
import {
  recordImportRunFinished,
  recordImportRunStarted,
} from "#src/features/assembly-site/server/repositories/import-run-repository.ts";
import { pruneImportRecords } from "#src/features/assembly-site/server/services/prune-import-records.ts";
import { runAssemblySiteImport } from "#src/features/assembly-site/server/services/run-assembly-site-import.ts";
import { createSiteFetcher } from "#src/features/assembly-site/server/services/site-fetcher.ts";

/** 失敗の内容の長さの上限。 */
const MAX_ERROR_MESSAGE_LENGTH = 500;

/**
 * 県議会サイトから会期と議案を取り込む。1ステップで1ページを読み、
 * ステップの間をあける。ステップの間で渡すのは URL や ID などの小さな値だけ。
 * 取り込んだ議案は下書きか「変更の候補」になり、自動では公開しない。
 * terms を渡すと、その会期だけを読む（過去の会期を1回だけ取り込むとき）。
 * 始まりと終わりを assembly_site_import_runs に記録する（管理画面で状態を見せるため）。
 * 最後に、古い取得記録と実行の記録を消す（残す日数は assembly-site-settings.ts）。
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
  async run({ payload, instanceId }, step) {
    await step.do("実行の始まりを記録する", () =>
      recordImportRunStarted(db, {
        workflowInstanceId: instanceId,
        trigger: payload.trigger,
        terms: payload.terms ?? null,
      })
    );
    const deps = { db, fetchPage: createSiteFetcher() };
    try {
      const result = await runAssemblySiteImport(
        deps,
        {
          // 戻り値は JSON にできる値だけ（null・配列・オブジェクト・真偽値）。
          step: (name, run) =>
            step.do(name, run as () => Promise<never>) as Promise<never>,
          pause: (name) => step.sleep(name, FETCH_INTERVAL),
        },
        { terms: payload.terms }
      );
      await step.do("実行の終わりを記録する", () =>
        recordImportRunFinished(db, instanceId, {
          status: "succeeded",
          result: {
            pages: result.pages,
            sessions: result.sessions.length,
            skipped: result.skipped.length,
          },
        })
      );
      await step.do("古い記録を消す", async () => {
        try {
          return await pruneImportRecords(db, new Date());
        } catch (error) {
          // 消せなくても取り込みは済んでいるので、実行は失敗にしない（次の実行で消す）。
          console.error(
            "古い記録を消せなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await step.do("実行の失敗を記録する", () =>
        recordImportRunFinished(db, instanceId, {
          status: "failed",
          errorMessage: message.slice(0, MAX_ERROR_MESSAGE_LENGTH),
        })
      );
      throw error;
    }
  },
});
