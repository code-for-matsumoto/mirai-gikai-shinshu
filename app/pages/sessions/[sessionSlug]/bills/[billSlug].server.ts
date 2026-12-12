import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import type { PageParams } from "void/routes";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { CHAT_MODEL } from "#src/features/bill-chat/shared/types/chat-values.ts";
import {
  loadInterviewEntrance,
  loadInterviewReportLink,
} from "#src/features/bill-interviews/server/services/public-interview-pages.ts";
import { loadBillPage } from "#src/features/bills/server/services/public-bill-pages.ts";
import { billShareImageCard } from "#src/features/share-images/shared/utils/share-image-cards.ts";
import {
  billShareImagePath,
  shareImageMeta,
} from "#src/features/share-images/shared/utils/share-image-meta.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug, billSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/bills/[billSlug]">;
  // 下書きの議案・ない議案は、公開ページ用の読み出しが null を返すので 404 になる。
  const data = await loadBillPage(
    db,
    sessionSlug,
    billSlug,
    toJapanDate(new Date())
  );
  if (!data) {
    throw new HTTPException(404);
  }
  // AI チャットは、公開している解説があり、LLM のキーがあるときだけ出す。
  // 読む人によって変わらない値なので、ページをエッジキャッシュに載せてよい。
  const chatAvailable =
    data.explanations !== null &&
    checkAiAvailability(env, CHAT_MODEL).available;
  // AI インタビューの入口は、管理者が開いていて、サイト全体で受け付けているときだけ出す。
  // LLM のキーは問わない（キーがなければ、インタビューの画面で「いまは使えません」と出る）。
  // 開く・閉じる・受け付けを止めるときに、このページのキャッシュを消す。
  const interviewOpen =
    data.explanations !== null &&
    (await loadInterviewEntrance(db, sessionSlug, billSlug));
  // AI インタビューのレポートは、公開しているときだけリンクする（公開・非公開のときに、
  // このページのキャッシュを消す）。
  const interviewReportPublished = await loadInterviewReportLink(
    db,
    sessionSlug,
    billSlug
  );
  return { ...data, chatAvailable, interviewOpen, interviewReportPublished };
});

export const head = defineHead<Props>((_c, { session, bill, explanations }) => {
  const title = `${bill.title}（${session.name} ${bill.numberLabel}）`;
  // 解説があれば、その要約を説明にする（「ふつう」を優先）。
  const explanation = explanations?.standard ?? explanations?.detailed;
  const description = explanation
    ? explanation.summary
    : `長野県議会 ${session.name}の${bill.numberLabel}「${bill.title}」の提出者・審議の流れ・議決の結果。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
      ...shareImageMeta(
        billShareImagePath(session.slug, bill.slug),
        billShareImageCard(session, bill)
      ),
    ],
  };
});
