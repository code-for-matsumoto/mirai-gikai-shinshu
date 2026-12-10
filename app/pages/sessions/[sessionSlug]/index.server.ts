import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadSessionPage } from "#src/features/bills/server/services/public-bill-pages.ts";
import { parseBillListFilter } from "#src/features/bills/shared/utils/bill-list-filter.ts";
import { loadSessionBudgetSummary } from "#src/features/budgets/server/services/public-budget-pages.ts";
import { sessionShareImageCard } from "#src/features/share-images/shared/utils/share-image-cards.ts";
import {
  sessionShareImagePath,
  shareImageMeta,
} from "#src/features/share-images/shared/utils/share-image-meta.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
// 絞り込みのクエリ（kind・result）は、void.config.ts の
// routing.revalidateQueryAllowlist でキャッシュの鍵に入れている。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]">;
  const filter = parseBillListFilter({
    kind: c.req.query("kind"),
    result: c.req.query("result"),
  });
  const [data, budget] = await Promise.all([
    loadSessionPage(db, sessionSlug, filter, toJapanDate(new Date())),
    // この会期で審議する当初予算（公開しているときだけ）。
    loadSessionBudgetSummary(db, sessionSlug),
  ]);
  if (!data) {
    throw new HTTPException(404);
  }
  return { ...data, budget };
});

export const head = defineHead<Props>((_c, { session }) => {
  const title = `${session.name}の議案`;
  const description = `長野県議会 ${session.name}に提出された議案の一覧。番号・件名・種類・議決の結果をまとめています。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
      ...shareImageMeta(
        sessionShareImagePath(session.slug),
        sessionShareImageCard(session)
      ),
    ],
  };
});
