import { findAssemblySessionByTerm } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { parseAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { ASSEMBLY_SESSION_STATUS_LABELS } from "#src/features/assembly-sessions/shared/utils/assembly-session-status.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { findPublishedExplanations } from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import { EXPLANATION_LEVELS } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { findPublishedBillDetailByNumber } from "#src/features/bills/server/repositories/bill-repository.ts";
import { loadFeaturedBillCards } from "#src/features/bills/server/services/bill-cards.ts";
import { loadHomePage } from "#src/features/bills/server/services/public-bill-pages.ts";
import type { BillResult } from "#src/features/bills/shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import { parseBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import {
  billHref,
  sessionHref,
} from "#src/features/bills/shared/utils/public-paths.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  ChatMaterialInput,
  SiteChatMaterialInput,
} from "../../shared/utils/build-chat-prompt.ts";

export type ChatTarget = {
  billId: number;
  material: ChatMaterialInput;
};

/**
 * 議案のページの答えの材料を、公開ページ用の読み出しだけで読む。議案が公開されていなければ null。
 * requireExplanation（既定は true）のときは、公開している解説が1つもない議案も null
 * （AI インタビューは、解説のある議案だけで開くため）。AI チャットは false で呼び、
 * 解説のない議案でも答える（2026-12-12 に運営者が決めた）。
 * 解説は公開した版（published_*）だけで、書きかけの版・AI の下書きは読まない。
 */
export async function loadChatTarget(
  db: Database,
  page: { sessionSlug: string; billSlug: string },
  options: { requireExplanation?: boolean } = {}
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
  if (explanations.length === 0 && options.requireExplanation !== false) {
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

function formatResultLabel(
  result: BillResult | null,
  decidedOn: string | null
): string {
  if (result === null) {
    return "まだ議決されていません";
  }
  const label = BILL_RESULT_LABELS[result];
  return decidedOn ? `${label}（${formatJapaneseDate(decidedOn)}）` : label;
}

/**
 * 議案のページでないページ（トップ・会期・用語集 など）の答えの材料を、トップと同じ
 * 公開ページ用の読み出しで読む（公開している議案と、公開した解説の見出し・要約だけ）。
 */
export async function loadSiteChatMaterial(
  db: Database,
  today: string
): Promise<SiteChatMaterialInput> {
  const [home, featuredBills] = await Promise.all([
    loadHomePage(db, today),
    loadFeaturedBillCards(db, today),
  ]);
  const session = home.featured?.session ?? null;
  return {
    featuredSession: session
      ? {
          name: session.name,
          href: sessionHref(session.slug),
          statusLabel: ASSEMBLY_SESSION_STATUS_LABELS[session.status],
          openedOn: session.openedOn,
          closedOn: session.closedOn,
          billCount: session.billCount,
        }
      : null,
    featuredBills: featuredBills.map((card) => ({
      href: billHref(card.session.slug, card.bill.slug),
      sessionName: card.session.name,
      numberLabel: card.bill.numberLabel,
      title: card.bill.title,
      resultLabel: formatResultLabel(card.bill.result, card.bill.decidedOn),
      explanation: card.explanation,
    })),
  };
}
