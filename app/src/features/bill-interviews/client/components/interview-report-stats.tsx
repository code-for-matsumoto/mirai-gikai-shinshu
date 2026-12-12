import type { InterviewReportStanceKey } from "../../shared/types/interview-report-values.ts";

export type InterviewReportStanceRow = {
  key: InterviewReportStanceKey;
  label: string;
  count: number;
};

/**
 * 材料にした回答の数・集めた期間・立場ごとの件数。数は DB から数えたもの（AI が書いたもの
 * ではない）。公開ページと管理画面で使う。
 */
export function InterviewReportStats({
  responseCount,
  period,
  stanceRows,
}: {
  responseCount: number;
  period: string;
  stanceRows: InterviewReportStanceRow[];
}) {
  return (
    <div className="space-y-3">
      <dl className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-surface-muted px-4 py-3">
          <dt className="text-sm text-ink-muted">もとにした回答</dt>
          <dd className="text-xl font-bold">{responseCount}件</dd>
        </div>
        <div className="rounded-xl bg-surface-muted px-4 py-3">
          <dt className="text-sm text-ink-muted">もとにした回答が届いた期間</dt>
          <dd className="font-bold">{period}</dd>
        </div>
      </dl>
      <table className="w-full border-collapse text-sm">
        <caption className="pb-1 text-left font-bold">
          回答した人が選んだ、議案とのかかわり（立場）
        </caption>
        <thead>
          <tr className="border-b border-line-strong">
            <th scope="col" className="py-1 pr-3 text-left font-bold">
              かかわり
            </th>
            <th
              scope="col"
              className="py-1 text-right font-bold whitespace-nowrap"
            >
              件数
            </th>
          </tr>
        </thead>
        <tbody>
          {stanceRows.map((row) => (
            <tr key={row.key} className="border-b border-line">
              <th scope="row" className="py-1 pr-3 text-left font-normal">
                {row.label}
              </th>
              <td className="py-1 text-right whitespace-nowrap tabular-nums">
                {row.count}件
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
