import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  type ChatTurn,
  deleteChatConversation,
  findChatConversationTurns,
} from "#src/features/bill-chat/server/repositories/chat-request-repository.ts";
import {
  formatChatConversationAuditLabel,
  isChatConversationId,
} from "#src/features/bill-chat/shared/utils/chat-admin-query.ts";
import { findBillDetailForAdmin } from "#src/features/bills/server/repositories/bill-repository.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function conversationIdOf(c: { req: { param: () => unknown } }): string | null {
  const { conversationId } =
    c.req.param() as PageParams<"/admin/chats/[conversationId]">;
  return isChatConversationId(conversationId) ? conversationId : null;
}

async function loadConversation(conversationId: string | null): Promise<{
  turns: ChatTurn[];
  bill: { id: number; label: string; published: boolean } | null;
} | null> {
  if (conversationId === null) {
    return null;
  }
  const turns = await findChatConversationTurns(db, conversationId);
  if (turns.length === 0) {
    return null;
  }
  const billId = turns.find((turn) => turn.billId !== null)?.billId ?? null;
  const detail =
    billId === null ? null : await findBillDetailForAdmin(db, billId);
  const bill = detail?.bill ?? null;
  return {
    turns,
    bill: bill
      ? {
          id: bill.id,
          label: formatBillAuditLabel(bill),
          published: bill.publishStatus === "published",
        }
      : null,
  };
}

function parseCitedSources(value: string | null): number[] {
  if (value === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is number => Number.isInteger(item))
      : [];
  } catch {
    return [];
  }
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const conversationId = conversationIdOf(c);
  const conversation = await loadConversation(conversationId);
  if (conversationId === null || conversation === null) {
    return c.notFound();
  }
  const shell = await loadAdminShell(db, admin, c.req.query());
  return {
    shell,
    conversationId,
    bill: conversation.bill,
    turns: conversation.turns.map((turn) => ({
      id: turn.id,
      createdAt: turn.createdAt,
      question: turn.question,
      answer: turn.answer,
      outcome: turn.outcome,
      errorKind: turn.errorKind,
      citedSources: parseCitedSources(turn.citedSources),
      modelId: turn.modelId,
      durationMs: turn.durationMs,
      inputTokens: turn.inputTokens,
      outputTokens: turn.outputTokens,
      estimatedCostMicroUsd: turn.estimatedCostMicroUsd,
    })),
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 会話を消す（個人の情報が書かれていたときなど）。記録には、議案と会話の始まった
  // 日時だけを残す（質問と答えの本文は残さない）。
  delete: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const conversationId = conversationIdOf(c);
    const conversation = await loadConversation(conversationId);
    if (conversationId === null || conversation === null) {
      return redirectWithNotice(c, "/admin/chats", { kind: "not_found" });
    }
    const deleted = await deleteChatConversation(db, conversationId);
    if (deleted > 0) {
      await recordAuditLog(db, {
        actor: admin,
        action: "chat_conversation_deleted",
        target: {
          type: "bill",
          id: conversation.bill?.id ?? "",
          label: formatChatConversationAuditLabel(
            conversation.bill?.label ?? null,
            conversation.turns[0].createdAt
          ),
        },
      });
    }
    return redirectWithNotice(c, "/admin/chats", {
      kind: deleted > 0 ? "chat_conversation_deleted" : "not_found",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "AI チャットの会話 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
