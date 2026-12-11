import { ErrorReportForm } from "./error-report-form.tsx";

/**
 * 公開ページの「誤りを知らせる」の節。フォームは、開いたときだけ出す（<details>）。
 * 開け閉めは、画面の JavaScript がなくてもできる。
 * 報告を受け付けるページは report-page-path.ts の parseReportablePagePath で決まる
 * （いまは議案のページだけ）。ほかのページに置くときは、そちらにも足す。
 */
export function ErrorReportSection({ pagePath }: { pagePath: string }) {
  return (
    <section aria-labelledby="error-report-heading" className="space-y-4">
      <h2 id="error-report-heading" className="text-xl font-bold">
        誤りを知らせる
      </h2>
      <p className="leading-relaxed">
        このページの内容に誤りを見つけたら、知らせてください。名前や連絡先は要りません。
      </p>
      <details className="rounded-2xl border border-line-strong bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-bold text-primary">
          報告のフォームを開く
        </summary>
        <div className="border-t border-line p-4">
          <ErrorReportForm pagePath={pagePath} />
        </div>
      </details>
    </section>
  );
}
