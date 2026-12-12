import { Link } from "@void/react";
import { ArrowLeft, Trash2 } from "lucide-react";
import type { Href } from "void/routes";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  CHAT_REQUEST_OUTCOME_LABELS,
  describeChatLimitReason,
} from "#src/features/bill-chat/shared/utils/chat-labels.ts";
import { CHAT_RETENTION_DAYS } from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import type { Props } from "./[conversationId].server.ts";

const linkClass = "text-primary underline underline-offset-4";

export default function AdminChatConversationPage({
  shell,
  conversationId,
  bill,
  turns,
  now,
}: Props) {
  const nowDate = new Date(now);
  const startedAt = turns[0]?.createdAt ?? now;
  return (
    <AdminShell
      shell={shell}
      title="AI チャットの会話"
      description={
        <p>
          送られた質問と AI の答えを、そのまま出しています（HTML
          として読ませず、URL
          らしい文字もリンクにしていません。開くときは、確かめてからアドレス欄に写してください）。答えの[出典N]は、答えたときに
          AI に渡した出典の一覧の番号です。
        </p>
      }
    >
      <p>
        <Link
          href="/admin/chats"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          会話の一覧に戻る
        </Link>
      </p>

      <dl className="divide-y divide-line border-y border-line">
        <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
          <dt className="text-sm font-bold text-ink-muted">議案</dt>
          <dd className="break-words">
            {bill ? (
              <>
                <Link
                  href={`/admin/bills/${bill.id}` as Href}
                  className={linkClass}
                >
                  {bill.label}
                </Link>
                {!bill.published && (
                  <span className="ml-2 text-sm text-ink-muted">
                    （いまは下書き）
                  </span>
                )}
              </>
            ) : (
              <span className="text-ink-muted">
                なし（議案のページ以外からの質問）
              </span>
            )}
          </dd>
        </div>
        <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
          <dt className="text-sm font-bold text-ink-muted">始まった日時</dt>
          <dd>
            <time dateTime={startedAt}>
              {formatJapanDateTime(startedAt, nowDate)}
            </time>
            （{CHAT_RETENTION_DAYS}日たつと消えます）
          </dd>
        </div>
      </dl>

      <ol aria-label="質問と答え" className="space-y-6">
        {turns.map((turn, index) => (
          <li
            key={turn.id}
            className="space-y-3 rounded border border-line p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              <span className="font-bold text-ink">質問 {index + 1}</span>
              <time dateTime={turn.createdAt}>
                {formatJapanDateTime(turn.createdAt, nowDate)}
              </time>
              <span>{CHAT_REQUEST_OUTCOME_LABELS[turn.outcome]}</span>
              {turn.outcome === "refused" && (
                <span>（{describeChatLimitReason(turn.errorKind)}）</span>
              )}
              {turn.outcome === "failed" && turn.errorKind && (
                <span>（{turn.errorKind}）</span>
              )}
            </div>
            <section className="space-y-1">
              <h2 className="text-sm font-bold">質問</h2>
              {/* 文字のまま出す（HTML として読ませない・リンクにしない）。 */}
              <p className="whitespace-pre-wrap break-words rounded bg-surface-muted p-3">
                {turn.question}
              </p>
            </section>
            <section className="space-y-1">
              <h2 className="text-sm font-bold">AI の答え</h2>
              {turn.answer === null ? (
                <p className="text-sm text-ink-muted">
                  {turn.outcome === "refused"
                    ? "上限で断ったので、答えは作っていません。"
                    : "答えは届いていません。"}
                </p>
              ) : (
                <p className="whitespace-pre-wrap break-words rounded border border-line p-3">
                  {turn.answer}
                </p>
              )}
              {turn.outcome !== "refused" && (
                <p className="text-sm text-ink-muted">
                  示した出典:{" "}
                  {turn.citedSources.length === 0
                    ? "なし"
                    : turn.citedSources
                        .map((number) => `[出典${number}]`)
                        .join(" ")}
                  ・{turn.modelId}
                  {turn.inputTokens !== null &&
                    `・入力 ${turn.inputTokens} / 出力 ${turn.outputTokens ?? 0} トークン`}
                  {turn.estimatedCostMicroUsd !== null &&
                    `・${formatMicroUsd(turn.estimatedCostMicroUsd)}`}
                  {turn.durationMs !== null &&
                    `・${(turn.durationMs / 1000).toFixed(1)}秒`}
                </p>
              )}
            </section>
          </li>
        ))}
      </ol>

      <section aria-labelledby="chat-delete-heading" className="space-y-3">
        <h2 id="chat-delete-heading" className="text-lg font-bold">
          この会話を消す
        </h2>
        <p className="text-sm">
          個人の情報が書かれていたときなど、{CHAT_RETENTION_DAYS}
          日を待たずに消すときに使います。この会話の質問と答えをすべて消し、元に戻せません。操作の記録には、議案と会話の始まった日時だけを残します。
        </p>
        <ActionForm
          action="/admin/chats/[conversationId]?delete"
          params={{ conversationId }}
          label="会話の削除"
          confirm={{
            title: "この会話を消しますか",
            body: [
              `質問と答え${turns.length}件をすべて消します。元に戻せません。`,
              "操作の記録には、議案と会話の始まった日時だけを残します。",
            ],
            confirmLabel: "消す",
            tone: "danger",
          }}
        >
          <SubmitButton variant="danger">
            <Trash2 aria-hidden="true" className="size-4" />
            この会話を消す
          </SubmitButton>
        </ActionForm>
      </section>
    </AdminShell>
  );
}
