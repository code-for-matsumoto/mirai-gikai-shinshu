import type { BudgetLineView } from "../../shared/utils/budget-view.ts";

/*
 * 分野ごとの金額の、横棒のグラフと表。
 * - グラフは HTML と CSS の棒で描く（依存を足さない）。読み上げでは飛ばし（aria-hidden）、
 *   同じ数字を、すぐ下の表で読めるようにする
 * - 色だけで見分けさせない。棒のそばに金額・割合・増減を文字で出し、
 *   今年度と前の年度の棒は、太さと凡例の文でも見分けられるようにする
 * - 表とグラフは、同じ行（buildBudgetLineViews）から描く
 */

function Legend({
  fiscalYearLabel,
  previousFiscalYearLabel,
  hasPrevious,
}: {
  fiscalYearLabel: string;
  previousFiscalYearLabel: string;
  hasPrevious: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-6 rounded-sm bg-primary" />
        {fiscalYearLabel}（太い棒）
      </span>
      {hasPrevious && (
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-6 rounded-sm bg-line-strong" />
          {previousFiscalYearLabel}（細い棒）
        </span>
      )}
    </p>
  );
}

function BarChart({
  lines,
  fiscalYearLabel,
  previousFiscalYearLabel,
}: {
  lines: BudgetLineView[];
  fiscalYearLabel: string;
  previousFiscalYearLabel: string;
}) {
  const hasPrevious = lines.some((line) => line.previousBarWidth !== null);
  return (
    <div aria-hidden="true" className="space-y-3">
      <Legend
        fiscalYearLabel={fiscalYearLabel}
        previousFiscalYearLabel={previousFiscalYearLabel}
        hasPrevious={hasPrevious}
      />
      <ol className="space-y-3">
        {lines.map((line) => (
          <li key={line.name} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-bold">{line.name}</span>
              <span className="tabular-nums">
                {line.amountLabel}
                {line.shareLabel && (
                  <span className="text-sm text-ink-muted">
                    （{line.shareLabel}）
                  </span>
                )}
              </span>
            </div>
            <div className="space-y-0.5">
              <div
                className="h-3 rounded-sm bg-primary"
                style={{ width: `${line.barWidth}%` }}
              />
              {line.previousBarWidth !== null && (
                <div
                  className="h-1.5 rounded-sm bg-line-strong"
                  style={{ width: `${line.previousBarWidth}%` }}
                />
              )}
            </div>
            {line.changeLabel && (
              <p className="text-sm text-ink-muted">
                前の年度から {line.changeLabel}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function LineTable({
  caption,
  lines,
  fiscalYearLabel,
  previousFiscalYearLabel,
  total,
}: {
  caption: string;
  lines: BudgetLineView[];
  fiscalYearLabel: string;
  previousFiscalYearLabel: string;
  total: {
    label: string;
    exactLabel: string;
    previousLabel: string | null;
    changeLabel: string | null;
  };
}) {
  return (
    // 狭い画面では横に送って読む。キーボードでも送れるよう、領域に名前とフォーカスを付ける。
    <section
      aria-label={`${caption}（表）`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: 横に送る表を、キーボードで送れるようにする
      tabIndex={0}
      className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary"
    >
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="pb-2 text-left font-bold">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong">
            <th scope="col" className="py-2 pr-3">
              項目
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              {fiscalYearLabel}
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              割合
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              {previousFiscalYearLabel}
            </th>
            <th scope="col" className="py-2 text-right">
              増減
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {lines.map((line) => (
            <tr key={line.name}>
              <th scope="row" className="py-2 pr-3 font-normal">
                {line.name}
              </th>
              <td className="py-2 pr-3 text-right tabular-nums">
                {line.amountLabel}
                <span className="block text-xs text-ink-muted">
                  {line.exactLabel}
                </span>
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {line.shareLabel ?? "―"}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {line.previousLabel ?? "―"}
                {line.previousExactLabel && (
                  <span className="block text-xs text-ink-muted">
                    {line.previousExactLabel}
                  </span>
                )}
              </td>
              <td className="py-2 text-right tabular-nums">
                {line.changeLabel ?? "―"}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line-strong font-bold">
            <th scope="row" className="py-2 pr-3">
              一般会計の総額
            </th>
            <td className="py-2 pr-3 text-right tabular-nums">
              {total.label}
              <span className="block text-xs font-normal text-ink-muted">
                {total.exactLabel}
              </span>
            </td>
            <td className="py-2 pr-3 text-right tabular-nums">100%</td>
            <td className="py-2 pr-3 text-right tabular-nums">
              {total.previousLabel ?? "―"}
            </td>
            <td className="py-2 text-right tabular-nums">
              {total.changeLabel ?? "―"}
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

/** 分野ごとの金額（歳出・歳入）の節。グラフと、同じ数字の表。 */
export function BudgetLineSection({
  id,
  title,
  description,
  lines,
  fiscalYearLabel,
  previousFiscalYearLabel,
  total,
}: {
  id: string;
  title: string;
  description: string;
  lines: BudgetLineView[];
  fiscalYearLabel: string;
  previousFiscalYearLabel: string;
  total: {
    label: string;
    exactLabel: string;
    previousLabel: string | null;
    changeLabel: string | null;
  };
}) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      <p className="leading-relaxed">{description}</p>
      <BarChart
        lines={lines}
        fiscalYearLabel={fiscalYearLabel}
        previousFiscalYearLabel={previousFiscalYearLabel}
      />
      <LineTable
        caption={`${title}の金額（多い順）`}
        lines={lines}
        fiscalYearLabel={fiscalYearLabel}
        previousFiscalYearLabel={previousFiscalYearLabel}
        total={total}
      />
    </section>
  );
}
