import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadFeaturedBillCards } from "#src/features/bills/server/services/bill-cards.ts";
import { loadHomePage } from "#src/features/bills/server/services/public-bill-pages.ts";
import { loadLatestBudgetSummary } from "#src/features/budgets/server/services/public-budget-pages.ts";
import { loadRecentUpdates } from "#src/features/site-updates/server/services/site-updates.ts";
import { HOME_RECENT_UPDATE_LIMIT } from "#src/features/site-updates/shared/utils/feed-settings.ts";
import { loadThemeSummaries } from "#src/features/themes/server/services/public-theme-pages.ts";

export type Props = InferProps<typeof loader>;

// 公開ページはエッジキャッシュに載せる。古いまま見えてよいのは5分まで。
// 議案・解説を公開・更新したとき、訂正を足したとき、注目の議案の指定・解除、
// テーマの編集・付け外し、当初予算の公開・更新・非公開のときは、
// その action から void/isr の revalidate でパージする。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  const today = toJapanDate(new Date());
  const [home, recentUpdates, featuredBills, themes, budget] =
    await Promise.all([
      loadHomePage(db, today),
      loadRecentUpdates(db, HOME_RECENT_UPDATE_LIMIT),
      loadFeaturedBillCards(db, today),
      loadThemeSummaries(db),
      loadLatestBudgetSummary(db),
    ]);
  return { ...home, recentUpdates, featuredBills, themes, budget };
});

export const head = defineHead(() => {
  return { title: "長野県議会の議案を、わかりやすく" };
});
