import { Link } from "@void/react";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { interviewHref } from "../../shared/utils/interview-paths.ts";

/**
 * 議案のページの、AI インタビューの入口（#88）。管理者がこの議案のインタビューを開いていて、
 * サイト全体で受け付けているときだけ出す（pages/sessions/[sessionSlug]/bills/[billSlug].server.ts）。
 * ページはエッジキャッシュに載るので、読む人によって変わるものは出さない。
 */
export function InterviewEntrance({
  sessionSlug,
  billSlug,
}: {
  sessionSlug: string;
  billSlug: string;
}) {
  return (
    <section aria-labelledby="bill-interview-heading" className="space-y-4">
      <h2 id="bill-interview-heading" className="text-xl font-bold">
        この議案について、あなたの声を聞かせてください
      </h2>
      <div className="space-y-3 rounded-2xl bg-brand-soft-gradient p-5 sm:p-6">
        <p className="flex items-start gap-2 leading-relaxed">
          <MessagesSquare
            aria-hidden="true"
            className="mt-1 size-5 shrink-0 text-primary"
          />
          <span>
            AI
            が、この議案について5〜8つの質問をします。答えはまとめてレポートにし、このサイトで公開します。1人ずつの答えは公開しません。名前や連絡先は聞きません。
          </span>
        </p>
        <p>
          <Link
            href={interviewHref(sessionSlug, billSlug)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-gradient px-5 py-2 font-bold text-primary-ink"
          >
            インタビューに答える
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </p>
      </div>
    </section>
  );
}
