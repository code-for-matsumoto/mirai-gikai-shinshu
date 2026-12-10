import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadMemberQuestionNotices } from "#src/features/question-notices/server/services/public-question-notice-pages.ts";
import {
  loadPublishedFactionHistory,
  loadPublishedRoster,
} from "#src/features/roster/server/services/public-roster-pages.ts";
import {
  toFactionHistory,
  toMemberDetailView,
} from "#src/features/roster/shared/utils/roster-views.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。名簿は変わることが少ないので、古いまま見えてよいのは1時間まで。
// 管理画面で名簿か発言通告を公開したときは、revalidate({ paths }) で消す。
export const revalidate = 3600;

export const loader = defineHandler(async (c) => {
  const { memberSlug } = c.req.param() as PageParams<"/members/[memberSlug]">;
  // いま公開している名簿にいない議員（下書きの版にだけいる人を含む）は 404。
  const roster = await loadPublishedRoster(db);
  const member = roster ? toMemberDetailView(roster.content, memberSlug) : null;
  if (!roster || !member) {
    throw new HTTPException(404);
  }
  const [history, questionNotices] = await Promise.all([
    loadPublishedFactionHistory(db, member.slug),
    loadMemberQuestionNotices(db, member.slug),
  ]);
  return {
    member,
    history: toFactionHistory(history),
    questionNotices,
    sources: roster.sources,
  };
});

export const head = defineHead<Props>((_c, { member }) => {
  const title = `${member.name}（長野県議会議員）`;
  const description = `長野県議会議員 ${member.name}（${member.district.name}選挙区）の会派と委員会の所属。県議会のサイトの名簿をもとにしています。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
