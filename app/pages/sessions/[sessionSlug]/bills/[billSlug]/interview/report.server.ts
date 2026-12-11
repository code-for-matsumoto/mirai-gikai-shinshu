import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadInterviewReportPage } from "#src/features/bill-interviews/server/services/public-interview-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで（レポートの公開・更新・非公開と、インタビューを
// 開く・閉じるときに消す）。返すのは公開した版と件数だけで、回答は読まない。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug, billSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/bills/[billSlug]/interview/report">;
  // 下書きの議案・レポートを公開していない議案は 404。
  const data = await loadInterviewReportPage(db, sessionSlug, billSlug);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session, bill }) => {
  const title = `AI インタビューのレポート：${bill.title}（${session.name} ${bill.numberLabel}）`;
  const description = `長野県議会 ${session.name}の${bill.numberLabel}「${bill.title}」についての AI インタビューに寄せられた声を、論点ごとにまとめたレポート。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
