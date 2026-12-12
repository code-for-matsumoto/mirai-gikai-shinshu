import { db } from "void/db";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import {
  IMPORT_RUN_TARGETS,
  IMPORT_RUN_TRIGGERS,
} from "#src/features/assembly-site/shared/types/import-run-values.ts";
import { FETCH_INTERVAL } from "#src/features/assembly-site/server/assembly-site-settings.ts";
import {
  recordImportRunFinished,
  recordImportRunStarted,
} from "#src/features/assembly-site/server/repositories/import-run-repository.ts";
import { pruneImportRecords } from "#src/features/assembly-site/server/services/prune-import-records.ts";
import {
  type ImportRunner,
  runAssemblySiteImport,
} from "#src/features/assembly-site/server/services/run-assembly-site-import.ts";
import { runRosterImport } from "#src/features/assembly-site/server/services/run-roster-import.ts";
import { createSiteFetcher } from "#src/features/assembly-site/server/services/site-fetcher.ts";
import { deleteOldRateLimits } from "#src/features/auth/server/repositories/rate-limit-repository.ts";
import { pruneAiDraftSourceTexts } from "#src/features/ai-drafts/server/services/prune-ai-draft-source-texts.ts";
import { pruneChatRequests } from "#src/features/bill-chat/server/services/prune-chat-requests.ts";
import { pruneInterviewRequests } from "#src/features/bill-interviews/server/services/prune-interview-requests.ts";
import { pruneErrorReports } from "#src/features/error-reports/server/services/prune-error-reports.ts";
import { pruneQuestionSummaryDrafts } from "#src/features/question-summaries/server/services/prune-question-summary-drafts.ts";

/** 失敗の内容の長さの上限。 */
const MAX_ERROR_MESSAGE_LENGTH = 500;

/**
 * 県議会サイトから会期と議案・請願・陳情・発言通告（target: bills）、または会派・議員・委員会の名簿
 * （target: roster）を取り込む。1ステップで1ページを読み、ステップの間をあける。
 * ステップの間で渡すのは URL や ID、読んだ名簿などの小さな値だけ。
 * 取り込んだ議案は下書きか「変更の候補」に、名簿と発言通告は下書きの版になり、自動では公開しない。
 * terms を渡すと、その会期だけを読む（過去の会期を1回だけ取り込むとき）。
 * 始まりと終わりを assembly_site_import_runs に記録する（管理画面で状態を見せるため）。
 * 最後に、古い取得記録と実行の記録を消す（残す日数は assembly-site-settings.ts）。
 * ログインの回数の古い記録と、対応済みにしてから日数がたった誤りの報告、終わった AI の下書きの
 * 実行に残った資料の本文も、ここで消す。
 */
export default defineWorkflow({
  params: z.object({
    trigger: z.enum(IMPORT_RUN_TRIGGERS),
    target: z.enum(IMPORT_RUN_TARGETS).optional(),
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
    const target = payload.target ?? "bills";
    await step.do("実行の始まりを記録する", () =>
      recordImportRunStarted(db, {
        workflowInstanceId: instanceId,
        trigger: payload.trigger,
        target,
        terms: target === "bills" ? (payload.terms ?? null) : null,
      })
    );
    const deps = { db, fetchPage: createSiteFetcher() };
    const runner: ImportRunner = {
      // 戻り値は JSON にできる値だけ（null・配列・オブジェクト・真偽値）。
      step: (name, run) =>
        step.do(name, run as () => Promise<never>) as Promise<never>,
      pause: (name) => step.sleep(name, FETCH_INTERVAL),
    };
    try {
      let summary: Record<string, unknown>;
      if (target === "roster") {
        const result = await runRosterImport(deps, runner);
        summary = {
          pages: result.pages,
          roster: result.saved?.action ?? null,
          warnings: result.saved?.warnings ?? null,
          skipped: result.skipped.length,
        };
      } else {
        const result = await runAssemblySiteImport(deps, runner, {
          terms: payload.terms,
        });
        summary = {
          pages: result.pages,
          petitionPages: result.petitionPages,
          questionNoticePages: result.questionNoticePages,
          sessions: result.sessions.length,
          skipped: result.skipped.length,
        };
      }
      await step.do("実行の終わりを記録する", () =>
        recordImportRunFinished(db, instanceId, {
          status: "succeeded",
          result: summary,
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
      await step.do("ログインの回数の古い記録を消す", async () => {
        try {
          return await deleteOldRateLimits(db, new Date());
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          console.error(
            "ログインの回数の古い記録を消せなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      await step.do("対応済みの古い誤りの報告を消す", async () => {
        try {
          return await pruneErrorReports(db, new Date());
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          // 文言には報告の本文が入りうるので、種類だけを出す。
          console.error(
            "対応済みの古い誤りの報告を消せなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      await step.do("古い AI の要約の下書きを消す", async () => {
        try {
          return await pruneQuestionSummaryDrafts(db, new Date());
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          // 文言には会議録の抜き出しが入りうるので、種類だけを出す。
          console.error(
            "古い AI の要約の下書きを消せなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      await step.do("AI の下書きの実行に残った資料の本文を消す", async () => {
        try {
          return await pruneAiDraftSourceTexts(db);
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          console.error(
            "AI の下書きの実行に残った資料の本文を消せなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      await step.do("AI チャットの古い記録を片づける", async () => {
        try {
          return await pruneChatRequests(db, new Date());
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          console.error(
            "AI チャットの古い記録を片づけられなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      await step.do("AI インタビューの古い記録を片づける", async () => {
        try {
          return await pruneInterviewRequests(db, new Date());
        } catch (error) {
          // 消せなくても取り込みには関係しないので、実行は失敗にしない（次の実行で消す）。
          console.error(
            "AI インタビューの古い記録を片づけられなかった",
            error instanceof Error ? error.name : typeof error
          );
          return null;
        }
      });
      return summary;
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
