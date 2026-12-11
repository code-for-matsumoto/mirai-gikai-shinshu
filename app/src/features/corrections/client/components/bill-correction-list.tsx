import { Link } from "@void/react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { Correction } from "#src/features/site-policies/shared/types/policy-document.ts";

/**
 * 議案のページの訂正の記録。直した日と、何をどう直したかを出す
 * （訂正の方針: 直した解説のページに、直した日と内容を書く）。
 */
export function BillCorrectionList({
  corrections,
}: {
  corrections: readonly Correction[];
}) {
  return (
    <section
      aria-labelledby="bill-corrections"
      className="space-y-3 rounded-2xl border border-caution-line bg-caution-surface p-5 sm:p-6"
    >
      <h2 id="bill-corrections" className="text-xl font-bold">
        訂正
      </h2>
      <ol className="space-y-3">
        {corrections.map((correction, index) => (
          // 記録は消したり書き換えたりしないので、位置をキーにしてよい。
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
          <li key={index} className="space-y-1 leading-relaxed">
            <p>
              <strong>
                訂正（
                <time dateTime={correction.date}>
                  {formatJapaneseDate(correction.date)}
                </time>
                ）:
              </strong>{" "}
              {correction.summary}
            </p>
            <p className="text-sm text-ink-muted">理由: {correction.reason}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm">
        <Link
          href="/corrections"
          className="text-primary underline underline-offset-4"
        >
          訂正の履歴を見る
        </Link>
      </p>
    </section>
  );
}
