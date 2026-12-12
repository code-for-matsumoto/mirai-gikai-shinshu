import { Link } from "@void/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import {
  billHref,
  sessionHref,
} from "#src/features/bills/shared/utils/public-paths.ts";
import type { InterviewPageData } from "../../server/services/public-interview-pages.ts";
import { interviewReportHref } from "../../shared/utils/interview-paths.ts";
import { InterviewFlow } from "./interview-flow.tsx";

/**
 * AI インタビューのページ（#88）。受け付けていれば、同意 → 立場（任意）→ 対話 → 要約 →
 * 送る／やめる の画面（InterviewFlow）を出す。閉じている・サイト全体で止めているときは、
 * 「いまは受け付けていません」と出す。
 */
export function InterviewPageView({
  session,
  bill,
  open,
  goal,
  reportPublished,
}: InterviewPageData) {
  const billPath = billHref(session.slug, bill.slug);
  return (
    <article className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: bill.numberLabel, href: billPath },
            { label: "AI インタビュー" },
          ]}
        />
        <div className="space-y-3 rounded-3xl bg-surface p-5 sm:p-7">
          <p className="flex flex-wrap gap-x-2 text-sm text-ink-muted">
            <span>{session.name}</span>
            <span className="font-bold text-ink">{bill.numberLabel}</span>
          </p>
          <h1 className="text-2xl leading-snug font-bold sm:text-title">
            AI インタビュー：{bill.title}
          </h1>
          <p className="leading-relaxed">
            この議案について、AI
            が5〜8つの質問をします。あなたの暮らしや仕事とのかかわり、思うことを聞かせてください。集めた答えはまとめてレポートにし、このサイトで公開します。
          </p>
        </div>
      </div>

      {open ? (
        <>
          {goal && (
            <section aria-labelledby="interview-goal" className="space-y-3">
              <h2 id="interview-goal" className="text-xl font-bold">
                このインタビューで聞きたいこと
              </h2>
              <p className="whitespace-pre-wrap rounded-2xl bg-surface p-5 leading-relaxed sm:p-6">
                {goal}
              </p>
            </section>
          )}
          <InterviewFlow billPath={billPath} />
        </>
      ) : (
        <section
          aria-labelledby="interview-closed"
          className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <h2 id="interview-closed" className="text-xl font-bold">
            いまは受け付けていません
          </h2>
          <p className="leading-relaxed">
            この議案の AI
            インタビューは、いまは受け付けていません。議案の解説は、議案のページで読めます。
          </p>
        </section>
      )}

      {reportPublished && (
        <section
          aria-labelledby="interview-report-link"
          className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <h2 id="interview-report-link" className="text-xl font-bold">
            これまでの声のレポート
          </h2>
          <p className="leading-relaxed">
            この議案の AI
            インタビューに寄せられた声を、論点ごとにまとめたレポートを公開しています。
          </p>
          <p>
            <Link
              href={interviewReportHref(session.slug, bill.slug)}
              className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
            >
              レポートを読む
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        </section>
      )}

      <p>
        <Link
          href={billPath}
          className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          議案のページにもどる
        </Link>
      </p>
    </article>
  );
}
