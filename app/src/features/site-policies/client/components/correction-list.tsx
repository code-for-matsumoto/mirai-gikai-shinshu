import { Link } from "@void/react";
import { ProseParagraph } from "#src/components/ui/prose.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { Correction } from "../../shared/types/policy-document.ts";
import { sortCorrectionsNewestFirst } from "../../shared/utils/sort-corrections.ts";

/** 訂正の記録を新しい順に並べる。記録がないときは「まだありません」と出す。 */
export function CorrectionList({
  corrections,
}: {
  corrections: readonly Correction[];
}) {
  if (corrections.length === 0) {
    return <ProseParagraph>訂正は、まだありません。</ProseParagraph>;
  }
  return (
    <ol className="divide-y divide-line border-y border-line">
      {sortCorrectionsNewestFirst(corrections).map((correction, index) => (
        // 記録は消したり書き換えたりしないので、位置をキーにしてよい。
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
        <li key={index} className="space-y-1 py-4">
          <p className="text-sm text-ink-muted">
            <time dateTime={correction.date}>
              {formatJapaneseDate(correction.date)}
            </time>
          </p>
          <p className="font-bold">
            <Link
              href={correction.pagePath}
              className="text-primary underline underline-offset-4"
            >
              {correction.pageTitle}
            </Link>
          </p>
          <p>{correction.summary}</p>
          <p className="text-sm text-ink-muted">理由: {correction.reason}</p>
        </li>
      ))}
    </ol>
  );
}
