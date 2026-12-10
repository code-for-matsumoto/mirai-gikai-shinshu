import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadBudgetPage } from "#src/features/budgets/server/services/public-budget-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。当初予算の公開・更新・非公開のときは、
// その action が revalidate で消す。関係する議案の公開・非公開では消さないので、
// 議案の一覧は最長5分古いままのことがある。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { fiscalYear } = c.req.param() as PageParams<"/budgets/[fiscalYear]">;
  // 読めない年度と、公開していない年度は 404。
  const data = await loadBudgetPage(db, fiscalYear);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

// 共有用の画像は、サイト共通のもの（金額を画像に入れない。あとで変わる値のため）。
export const head = defineHead<Props>((_c, { budget }) => {
  const title = `${budget.fiscalYearLabel}の当初予算`;
  const description = `長野県の${budget.fiscalYearLabel}一般会計当初予算${budget.stage === "proposed" ? "案" : ""}を、分野ごとの金額・前の年度との比較・主な事業でまとめています。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
