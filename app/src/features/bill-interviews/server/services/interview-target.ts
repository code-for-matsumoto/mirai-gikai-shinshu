import { loadChatTarget } from "#src/features/bill-chat/server/services/chat-material.ts";
import type { Database } from "#src/lib/database.ts";
import type { InterviewMaterialInput } from "../../shared/utils/build-interview-prompt.ts";
import {
  findOpenInterviewForPublic,
  isInterviewIntakeAccepting,
} from "../repositories/interview-repository.ts";

/**
 * インタビューの相手にする議案。
 * - not_found: 公開している議案で、公開している解説があるものでない（ページも 404）
 * - not_accepting: インタビューを開いていない・サイト全体で受け付けを止めている
 */
export type InterviewTarget =
  | {
      kind: "open";
      billId: number;
      interviewId: number;
      material: InterviewMaterialInput;
    }
  | { kind: "not_accepting" }
  | { kind: "not_found" };

/**
 * 議案のページの区切りから、インタビューの相手を読む。議案と解説は、AI チャットと同じ
 * 公開ページ用の読み出し（公開した版だけ）で読む。
 */
export async function loadInterviewTarget(
  db: Database,
  page: { sessionSlug: string; billSlug: string }
): Promise<InterviewTarget> {
  const target = await loadChatTarget(db, page);
  if (target === null) {
    return { kind: "not_found" };
  }
  const [interview, accepting] = await Promise.all([
    findOpenInterviewForPublic(db, target.billId),
    isInterviewIntakeAccepting(db),
  ]);
  if (interview === null || !accepting) {
    return { kind: "not_accepting" };
  }
  return {
    kind: "open",
    billId: target.billId,
    interviewId: interview.id,
    material: {
      ...target.material,
      goal: interview.goal,
      pillars: interview.pillars,
    },
  };
}
