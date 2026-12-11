import { Search } from "lucide-react";
import { useId } from "react";
import {
  SEARCH_PATH,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_QUERY_PARAM,
} from "../../shared/utils/search-query.ts";

/**
 * 議案の検索のフォーム（トップと検索のページ）。
 * ふつうの GET のフォーム（`/search?q=…`）にする。画面の JavaScript が動く前でも、
 * 動いたあとでも、同じようにページを移って結果を出す。
 */
export function SearchForm({
  defaultValue = "",
  label = "議案を探す",
}: {
  defaultValue?: string;
  label?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <search aria-label={label}>
      <form action={SEARCH_PATH} method="get" className="space-y-1.5">
        <label htmlFor={id} className="block font-bold">
          {label}
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            type="search"
            name={SEARCH_QUERY_PARAM}
            defaultValue={defaultValue}
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            enterKeyHint="search"
            aria-describedby={hintId}
            placeholder="例: 予算、除雪"
            className="min-h-12 w-full min-w-0 rounded-full border border-line-strong bg-surface px-5 py-2 text-ink placeholder:text-ink-muted"
          />
          <button
            type="submit"
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-brand-gradient px-5 font-bold text-primary-ink"
          >
            <Search aria-hidden="true" className="size-5" />
            探す
          </button>
        </div>
        <p id={hintId} className="text-sm text-ink-muted">
          議案の件名と、このサイトの解説から探します。
        </p>
      </form>
    </search>
  );
}
