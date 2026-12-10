import type { Database } from "#src/lib/database.ts";
import {
  deleteFinishedQuestionSummarySourceTexts,
  deleteOldAiQuestionSummaryDrafts,
} from "../repositories/question-summary-run-repository.ts";
import { aiDraftRetentionCutoff } from "./question-summary-runs.ts";

/**
 * 作ってから AI_QUESTION_SUMMARY_DRAFT_RETENTION_DAYS 日たった AI の要約の下書き
 * （会議録からの抜き出しを含む）と、終わった実行に残った会議録の本文を消す。
 * 取り込みの Workflow の最後に呼ぶ（管理画面を開かない日が続いても消えるように）。
 * 消した下書きの数を返す。
 */
export async function pruneQuestionSummaryDrafts(
  db: Database,
  now: Date
): Promise<number> {
  await deleteFinishedQuestionSummarySourceTexts(db);
  return deleteOldAiQuestionSummaryDrafts(db, aiDraftRetentionCutoff(now));
}
