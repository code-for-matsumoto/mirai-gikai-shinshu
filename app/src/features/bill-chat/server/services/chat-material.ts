import { findAssemblySessionByTerm } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { parseAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { findPublishedExplanations } from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import { EXPLANATION_LEVELS } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { findPublishedBillDetailByNumber } from "#src/features/bills/server/repositories/bill-repository.ts";
import { parseBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import type { Database } from "#src/lib/database.ts";
import type { ChatMaterialInput } from "../../shared/utils/build-chat-prompt.ts";

export type ChatTarget = {
  billId: number;
  material: ChatMaterialInput;
};

/**
 * チャットの答えの材料を、公開ページ用の読み出しだけで読む。
 * 議案が公開されていない・公開している解説が1つもない議案は null（チャットを出さない議案）。
 * 解説は公開した版（published_*）だけで、書きかけの版・AI の下書きは読まない。
 */
export async function loadChatTarget(
  db: Database,
  page: { sessionSlug: string; billSlug: string }
): Promise<ChatTarget | null> {
  const term = parseAssemblySessionSlug(page.sessionSlug);
  const numbered = parseBillSlug(page.billSlug);
  if (!term || !numbered) {
    return null;
  }
  const session = await findAssemblySessionByTerm(db, term);
  if (!session) {
    return null;
  }
  const detail = await findPublishedBillDetailByNumber(db, {
    sessionId: session.id,
    numberSeries: numbered.series,
    number: numbered.number,
  });
  if (!detail) {
    return null;
  }
  const explanations = await findPublishedExplanations(db, detail.bill.id);
  if (explanations.length === 0) {
    return null;
  }
  // ふつう → くわしく の順にそろえる（出典の番号が毎回同じになるように）。
  const ordered = EXPLANATION_LEVELS.flatMap((level) =>
    explanations.filter((explanation) => explanation.level === level)
  );
  return {
    billId: detail.bill.id,
    material: {
      bill: {
        bill: detail.bill,
        session: detail.session,
        steps: detail.steps,
      },
      explanations: ordered.map((explanation) => ({
        level: explanation.level,
        headline: explanation.headline,
        summary: explanation.summary,
        body: explanation.body,
        sources: explanation.sources,
      })),
    },
  };
}
