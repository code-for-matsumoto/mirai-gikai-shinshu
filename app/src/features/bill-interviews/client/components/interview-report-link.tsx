import { Link } from "@void/react";
import { ArrowRight, FileText } from "lucide-react";
import { interviewReportHref } from "../../shared/utils/interview-paths.ts";

/**
 * 議案のページの、AI インタビューのレポートへのリンク（#89）。レポートを公開しているときだけ
 * 出す（pages/sessions/[sessionSlug]/bills/[billSlug].server.ts）。
 */
export function InterviewReportLink({
  sessionSlug,
  billSlug,
}: {
  sessionSlug: string;
  billSlug: string;
}) {
  return (
    <section
      aria-labelledby="bill-interview-report-heading"
      className="space-y-4"
    >
      <h2 id="bill-interview-report-heading" className="text-xl font-bold">
        AI インタビューのレポート
      </h2>
      <div className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6">
        <p className="flex items-start gap-2 leading-relaxed">
          <FileText
            aria-hidden="true"
            className="mt-1 size-5 shrink-0 text-primary"
          />
          <span>
            この議案についての AI
            インタビューに寄せられた声を、論点ごとにまとめました。答えたいと思った人の声をまとめたもので、統計的な調査ではありません。
          </span>
        </p>
        <p>
          <Link
            href={interviewReportHref(sessionSlug, billSlug)}
            className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
          >
            レポートを読む
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </p>
      </div>
    </section>
  );
}
