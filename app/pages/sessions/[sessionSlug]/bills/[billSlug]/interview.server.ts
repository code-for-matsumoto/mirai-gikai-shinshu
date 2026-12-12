import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadInterviewPage } from "#src/features/bill-interviews/server/services/public-interview-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで（開く・閉じる・受け付けを止めるときに消す）。
// 読む人によって変わる値は返さない。対話はブラウザのメモリにだけ持ち、API に送る。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug, billSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/bills/[billSlug]/interview">;
  // 下書きの議案・公開している解説のない議案は 404。閉じているときは 200 で
  // 「いまは受け付けていません」と出す（共有された URL から来た人に分かるように）。
  const data = await loadInterviewPage(db, sessionSlug, billSlug);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session, bill }) => {
  const title = `AI インタビュー：${bill.title}（${session.name} ${bill.numberLabel}）`;
  const description = `長野県議会 ${session.name}の${bill.numberLabel}「${bill.title}」について、AI の質問に答えて、あなたの声を届けるページ。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
