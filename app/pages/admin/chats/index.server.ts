import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  countChatConversations,
  findBillsWithChats,
  findChatConversationsForAdmin,
} from "#src/features/bill-chat/server/repositories/chat-request-repository.ts";
import {
  CHAT_CONVERSATIONS_PER_PAGE,
  chatConversationQuerySchema,
  countChatConversationPages,
  excerptChatText,
  toChatConversationFilter,
} from "#src/features/bill-chat/shared/utils/chat-admin-query.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const query = chatConversationQuerySchema.parse(c.req.query());
  const filter = toChatConversationFilter(query);
  const total = await countChatConversations(db, filter);
  const pages = countChatConversationPages(total);
  const page = Math.min(query.page, pages);
  const [shell, conversations, bills] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findChatConversationsForAdmin(db, {
      ...filter,
      limit: CHAT_CONVERSATIONS_PER_PAGE,
      offset: (page - 1) * CHAT_CONVERSATIONS_PER_PAGE,
    }),
    findBillsWithChats(db),
  ]);
  return {
    shell,
    query: { bill: query.bill, from: query.from, to: query.to },
    page,
    pages,
    total,
    bills: bills.map((bill) => ({
      id: bill.id,
      label: formatBillAuditLabel(bill),
      conversations: bill.conversations,
    })),
    // 一覧には最初の質問の頭だけを渡す（全文は1つの会話の画面で見る）。
    conversations: conversations.map((conversation) => ({
      conversationId: conversation.conversationId,
      billLabel: conversation.bill
        ? formatBillAuditLabel(conversation.bill)
        : null,
      startedAt: conversation.startedAt,
      lastAt: conversation.lastAt,
      questions: conversation.questions,
      refused: conversation.refused,
      failed: conversation.failed,
      excerpt: excerptChatText(conversation.firstQuestion),
    })),
    now: new Date().toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "AI チャットの会話 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
