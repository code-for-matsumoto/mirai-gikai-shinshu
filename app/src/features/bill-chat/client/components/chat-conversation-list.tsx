import { Link } from "@void/react";
import type { Href } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";

export type ChatConversationListItem = {
  conversationId: string;
  billLabel: string | null;
  startedAt: string;
  lastAt: string;
  questions: number;
  refused: number;
  failed: number;
  /** 最初の質問の頭（文字のまま出す。リンクにしない）。 */
  excerpt: string;
};

/**
 * AI チャットの会話の一覧（新しく始まった順）。質問は、HTML として読ませず文字のまま出し、
 * URL らしい文字もリンクにしない（知らないサイトへ管理者を誘導されないため）。
 */
export function ChatConversationList({
  conversations,
  now,
}: {
  conversations: ChatConversationListItem[];
  now: Date;
}) {
  if (conversations.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4">
        条件に合う会話はありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {conversations.map((conversation) => (
        <li key={conversation.conversationId} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              href={`/admin/chats/${conversation.conversationId}` as Href}
              className="font-bold text-primary underline underline-offset-4"
            >
              <time dateTime={conversation.startedAt}>
                {formatJapanDateTime(conversation.startedAt, now)}
              </time>
              に始まった会話
            </Link>
            <span className="text-sm text-ink-muted">
              質問 {conversation.questions}件
              {conversation.failed > 0 && `・失敗 ${conversation.failed}件`}
              {conversation.refused > 0 &&
                `・上限で断った ${conversation.refused}件`}
            </span>
          </div>
          <p className="text-sm break-words text-ink-muted">
            {conversation.billLabel ?? "（議案のページ以外からの質問）"}
          </p>
          <p className="break-words">{conversation.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}
