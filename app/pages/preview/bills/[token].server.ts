import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadBillPreviewPage } from "#src/features/bill-explanations/server/services/bill-preview-page.ts";

export type Props = InferProps<typeof loader>;

// プレビューは公開の前の内容なので、キャッシュしない。
// 検索エンジンに出さない・トークンを外に漏らさないための応答のヘッダーは、
// middleware/02.preview-headers.ts が付ける。
export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const { token } = c.req.param() as PageParams<"/preview/bills/[token]">;
  // ないトークン・作り直して使えなくなったトークンは 404。
  const data = await loadBillPreviewPage(db, token, toJapanDate(new Date()));
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session, bill }) => ({
  title: `プレビュー: ${bill.title}（${session.name} ${bill.numberLabel}）`,
  meta: [
    { name: "robots", content: "noindex, nofollow" },
    { name: "referrer", content: "no-referrer" },
  ],
}));
