import { Filter } from "lucide-react";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2";

/**
 * 管理画面の AI チャットの会話の一覧の絞り込み（議案・会話の始まった日）。GET のフォーム
 * なので、画面の JavaScript が動く前でも使える。
 */
export function ChatConversationFilterForm({
  bills,
  query,
}: {
  bills: { id: number; label: string; conversations: number }[];
  query: { bill?: number; from?: string; to?: string };
}) {
  return (
    <form
      method="get"
      action="/admin/chats"
      className="grid gap-3 rounded bg-surface-muted p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
    >
      <div className="space-y-1">
        <label htmlFor="chat-filter-bill" className="block text-sm">
          議案
        </label>
        <select
          id="chat-filter-bill"
          name="bill"
          defaultValue={query.bill === undefined ? "" : String(query.bill)}
          className={INPUT_CLASS}
        >
          <option value="">すべての議案</option>
          {bills.map((bill) => (
            <option key={bill.id} value={bill.id}>
              {bill.label}（{bill.conversations}件）
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="chat-filter-from" className="block text-sm">
          始まった日（から）
        </label>
        <input
          id="chat-filter-from"
          type="date"
          name="from"
          defaultValue={query.from ?? ""}
          className={INPUT_CLASS}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="chat-filter-to" className="block text-sm">
          始まった日（まで）
        </label>
        <input
          id="chat-filter-to"
          type="date"
          name="to"
          defaultValue={query.to ?? ""}
          className={INPUT_CLASS}
        />
      </div>
      <button type="submit" className={buttonClassName("secondary")}>
        <Filter aria-hidden="true" className="size-4" />
        絞り込む
      </button>
    </form>
  );
}
