import { Link } from "@void/react";
import type { Href } from "void/routes";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ChatConversationFilterForm } from "#src/features/bill-chat/client/components/chat-conversation-filter-form.tsx";
import { ChatConversationList } from "#src/features/bill-chat/client/components/chat-conversation-list.tsx";
import { chatConversationListHref } from "#src/features/bill-chat/shared/utils/chat-admin-query.ts";
import { CHAT_RETENTION_DAYS } from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import type { Props } from "./index.server.ts";

export default function AdminChatsPage({
  shell,
  query,
  page,
  pages,
  total,
  bills,
  conversations,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="AI チャットの会話"
      description={
        <>
          <p>
            公開ページの AI チャットで送られた質問と、AI
            の答えです。答えの誤りを見つけて解説と AI
            への指示を直すため、また、悪用に気づくために読みます。公開しません。送った人の名前・連絡先・IP
            アドレスは受け取っていません。
          </p>
          <p>
            会話は、受け付けてから{CHAT_RETENTION_DAYS}
            日たつと消えます。個人の情報が書かれていたときは、会話の画面から消してください。
          </p>
        </>
      }
    >
      <ChatConversationFilterForm bills={bills} query={query} />
      <p className="text-sm text-ink-muted">
        {total}件（{page} / {pages}ページ）
      </p>
      <ChatConversationList conversations={conversations} now={new Date(now)} />
      {pages > 1 && (
        <nav aria-label="ページ" className="flex flex-wrap gap-2">
          {page > 1 && (
            <Link
              href={
                chatConversationListHref({ ...query, page: page - 1 }) as Href
              }
              className={buttonClassName()}
            >
              新しい会話へ
            </Link>
          )}
          {page < pages && (
            <Link
              href={
                chatConversationListHref({ ...query, page: page + 1 }) as Href
              }
              className={buttonClassName()}
            >
              古い会話へ
            </Link>
          )}
        </nav>
      )}
    </AdminShell>
  );
}
