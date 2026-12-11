import { Link } from "@void/react";
import { Rss } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { FEED_PATH } from "../../shared/utils/feed-settings.ts";
import type { RecentUpdate } from "../../shared/utils/site-update-entries.ts";

/**
 * トップの「最近の更新」。フィード（/feed.xml）と同じ更新情報の、新しいもの数件と、
 * フィードへのリンク。更新がなければ出さない。
 */
export function RecentUpdates({ updates }: { updates: RecentUpdate[] }) {
  if (updates.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="recent-updates" className="space-y-4">
      <h2 id="recent-updates" className="text-xl font-bold sm:text-2xl">
        最近の更新
      </h2>
      <ul className="divide-y divide-line rounded-2xl bg-surface px-5">
        {updates.map((update) => (
          <li
            key={update.id}
            className="space-y-1 py-4 sm:flex sm:items-baseline sm:gap-4 sm:space-y-0"
          >
            <time
              dateTime={update.updatedOn}
              className="block text-sm text-ink-muted sm:w-36 sm:shrink-0"
            >
              {formatJapaneseDate(update.updatedOn)}
            </time>
            <Link
              href={update.path}
              className="block font-bold leading-snug text-primary underline-offset-4 hover:underline"
            >
              {update.title}
            </Link>
          </li>
        ))}
      </ul>
      <p>
        {/* フィードはページではないので、Link ではなく a で開く。 */}
        <a
          href={FEED_PATH}
          className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
        >
          <Rss aria-hidden="true" className="size-4" />
          更新情報を RSS（Atom）で受け取る
        </a>
      </p>
    </section>
  );
}
