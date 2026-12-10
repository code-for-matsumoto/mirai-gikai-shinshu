import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadHomePage } from "#src/features/bills/server/services/public-bill-pages.ts";
import { loadRecentUpdates } from "#src/features/site-updates/server/services/site-updates.ts";
import { HOME_RECENT_UPDATE_LIMIT } from "#src/features/site-updates/shared/utils/feed-settings.ts";

export type Props = InferProps<typeof loader>;

// 公開ページはエッジキャッシュに載せる。古いまま見えてよいのは5分まで。
// 議案・解説を公開・更新したとき、訂正を足したときは、その action から void/isr の
// revalidate でパージする（「最近の更新」も同じとき変わる）。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  const [home, recentUpdates] = await Promise.all([
    loadHomePage(db, toJapanDate(new Date())),
    loadRecentUpdates(db, HOME_RECENT_UPDATE_LIMIT),
  ]);
  return { ...home, recentUpdates };
});

export const head = defineHead(() => {
  return { title: "長野県議会の議案を、わかりやすく" };
});
