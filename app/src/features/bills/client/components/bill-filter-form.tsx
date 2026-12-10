import { Filter } from "lucide-react";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import {
  BILL_KINDS,
  BILL_PUBLISH_STATUSES,
} from "../../shared/types/bill-values.ts";
import {
  BILL_KIND_LABELS,
  BILL_PUBLISH_STATUS_LABELS,
} from "../../shared/utils/bill-labels.ts";

const SELECT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2";

/**
 * 議案の一覧の絞り込み。GET のフォームなので、画面の JavaScript が動く前でも使え、
 * 絞り込んだ URL をそのまま共有できる。
 */
export function BillFilterForm({
  sessions,
  filter,
}: {
  sessions: { id: number; name: string }[];
  filter: Record<string, string>;
}) {
  return (
    <form
      method="get"
      action="/admin/bills"
      className="grid gap-3 rounded bg-surface-muted p-3 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-end"
    >
      <div className="space-y-1">
        <label htmlFor="filter-session" className="block text-sm">
          会期
        </label>
        <select
          id="filter-session"
          name="session"
          defaultValue={filter.session ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">すべての会期</option>
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>
              {session.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="filter-status" className="block text-sm">
          公開の状態
        </label>
        <select
          id="filter-status"
          name="status"
          defaultValue={filter.status ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">すべて</option>
          {BILL_PUBLISH_STATUSES.map((status) => (
            <option key={status} value={status}>
              {BILL_PUBLISH_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="filter-kind" className="block text-sm">
          種類
        </label>
        <select
          id="filter-kind"
          name="kind"
          defaultValue={filter.kind ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">すべて</option>
          {BILL_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {BILL_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-h-11 items-center gap-2">
        <input
          id="filter-featured"
          type="checkbox"
          name="featured"
          value="1"
          defaultChecked={filter.featured === "1"}
          className="size-5"
        />
        <label htmlFor="filter-featured" className="text-sm">
          注目の議案だけ
        </label>
      </div>
      <button type="submit" className={buttonClassName("secondary")}>
        <Filter aria-hidden="true" className="size-4" />
        絞り込む
      </button>
    </form>
  );
}
