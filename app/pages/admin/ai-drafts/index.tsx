import { Link } from "@void/react";
import { CircleAlert, Sparkles } from "lucide-react";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { AiDraftBatchList } from "#src/features/ai-drafts/client/components/ai-draft-batch-list.tsx";
import { AiDraftRunList } from "#src/features/ai-drafts/client/components/ai-draft-run-list.tsx";
import type { Props } from "./index.server.ts";

export default function AdminAiDraftsPage({
  shell,
  modelIds,
  missing,
  month,
  runs,
  batches,
  chat,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="AI の下書き"
      description={
        <p>
          議案の解説、一般質問・代表質問の要約、AI
          インタビューのレポートの下書きを AI
          に作らせた記録と、使った量・おおよその費用です。公開ページの AI
          チャットの使った量も、下に出します。下書きは、議案の解説の画面（ふつう・くわしく）、質問の要約の画面、AI
          インタビューのレポートの画面から作ります。会期の議案の解説の下書きは、会期の資料を1回貼って、まとめて作らせることもできます。記録には、貼った資料や会議録やインタビューの回答の本文と、AI
          が書いた文を残しません。
        </p>
      }
    >
      {missing.length > 0 && (
        <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            AI
            を呼ぶための設定がされていないため、下書きは作れません（足りない設定:{" "}
            {missing.join("、")}）。
          </p>
        </div>
      )}

      <section aria-labelledby="ai-usage-heading" className="space-y-3">
        <h2 id="ai-usage-heading" className="text-lg font-bold">
          {month.label}に使った量
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "作らせた回数", value: `${month.runs}回` },
            { label: "入力トークン", value: month.inputTokens },
            { label: "出力トークン", value: month.outputTokens },
            { label: "費用（目安）", value: month.cost },
          ].map((item) => (
            <div key={item.label} className="rounded bg-surface-muted p-3">
              <dt className="text-sm text-ink-muted">{item.label}</dt>
              <dd className="text-xl font-bold">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-ink-muted">
          使うモデルは {modelIds.join("、")}{" "}
          です。費用は、記録したトークン数にプロバイダの公開している単価を掛けた目安で、請求の額とは違うことがあります（単価は
          src/features/ai/shared/data/ai-model-prices.ts）。日本時間の月の初めから数えています。
        </p>
      </section>

      <section aria-labelledby="ai-chat-heading" className="space-y-3">
        <h2 id="ai-chat-heading" className="text-lg font-bold">
          AI チャット（公開ページ）の使った量
        </h2>
        {chat.missing.length > 0 && (
          <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <p>
              AI を呼ぶための設定がされていないため、議案のページに AI
              チャットを出していません（足りない設定: {chat.missing.join("、")}
              ）。
            </p>
          </div>
        )}
        {/* 狭い画面では横に送って読む。キーボードでも送れるよう、領域に名前とフォーカスを付ける。 */}
        <section
          aria-label="AI チャットの使った量（表）"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: 横に送る表を、キーボードで送れるようにする
          tabIndex={0}
          className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary"
        >
          <table className="w-full min-w-[32rem] text-sm">
            <caption className="sr-only">AI チャットの使った量</caption>
            <thead>
              <tr className="border-b border-line text-left text-ink-muted">
                <th scope="col" className="py-2 pr-3 font-normal">
                  期間
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  質問の回数
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  うち答えられなかった
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  上限で断った
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  入力／出力トークン
                </th>
                <th scope="col" className="py-2 font-normal">
                  費用（目安）
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "今日", value: chat.today },
                { label: month.label, value: chat.month },
              ].map((row) => (
                <tr key={row.label} className="border-b border-line">
                  <th scope="row" className="py-2 pr-3 text-left font-bold">
                    {row.label}
                  </th>
                  <td className="py-2 pr-3">{row.value.requests}回</td>
                  <td className="py-2 pr-3">{row.value.notAnswered}回</td>
                  <td className="py-2 pr-3">{row.value.refused}回</td>
                  <td className="py-2 pr-3">
                    {row.value.inputTokens}／{row.value.outputTokens}
                  </td>
                  <td className="py-2">{row.value.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <p className="text-sm text-ink-muted">
          モデルは {chat.modelId}
          です。会話（質問と答えの本文）は「
          <Link
            href="/admin/chats"
            className="text-primary underline underline-offset-4"
          >
            AI チャット
          </Link>
          」の画面で読めます。「質問の回数」に、上限で断った質問は入れていません。「答えられなかった」は、読む人が止めたもの・長さの上限で切れたもの・失敗したものです。上限は、1人（匿名のセッション）あたり1時間に
          {chat.limits.sessionHourly}回・24時間に{chat.limits.sessionDaily}
          回、サイト全体で1日（日本時間）に{chat.limits.siteDailyRequests}
          回・費用の目安 {chat.limits.siteDailyCost}
          までです（src/features/bill-chat/shared/utils/chat-settings.ts）。
        </p>
      </section>

      <section aria-labelledby="ai-batches-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-batches-heading" className="text-lg font-bold">
            会期の議案の解説をまとめて作らせた記録（10件まで）
          </h2>
          <Link
            href="/admin/ai-drafts/batch"
            className={buttonClassName("secondary")}
          >
            <Sparkles aria-hidden="true" className="size-4" />
            まとめて作らせる
          </Link>
        </div>
        <AiDraftBatchList batches={batches} now={new Date(now)} />
      </section>

      <section aria-labelledby="ai-runs-heading" className="space-y-3">
        <h2 id="ai-runs-heading" className="text-lg font-bold">
          最近の記録（50件まで）
        </h2>
        <AiDraftRunList runs={runs} now={new Date(now)} />
      </section>
    </AdminShell>
  );
}
