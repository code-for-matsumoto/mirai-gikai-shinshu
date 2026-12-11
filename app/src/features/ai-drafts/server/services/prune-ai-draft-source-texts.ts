import type { Database } from "#src/lib/database.ts";
import { deleteFinishedAiDraftBatchSourceTexts } from "../repositories/ai-draft-batch-repository.ts";
import { deleteFinishedAiDraftSourceTexts } from "../repositories/ai-draft-repository.ts";

/**
 * 終わった実行に残った、貼った資料の本文を消す（1議案ずつの実行と、まとめての実行の両方）。
 * 実行の終わりに消しているので、ふつうは何もない。管理画面を開かない日が続いても消えるように、
 * 取り込みの Workflow の最後にも呼ぶ。消した件数を返す。
 */
export async function pruneAiDraftSourceTexts(db: Database): Promise<number> {
  const runs = await deleteFinishedAiDraftSourceTexts(db);
  const batches = await deleteFinishedAiDraftBatchSourceTexts(db);
  return runs + batches;
}
