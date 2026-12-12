import { Link } from "@void/react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { BillChatSection } from "#src/features/bill-chat/client/components/bill-chat-section.tsx";
import { InterviewEntrance } from "#src/features/bill-interviews/client/components/interview-entrance.tsx";
import { InterviewReportLink } from "#src/features/bill-interviews/client/components/interview-report-link.tsx";
import { BillExplanationSection } from "#src/features/bill-explanations/client/components/bill-explanation-section.tsx";
import { BillCorrectionList } from "#src/features/corrections/client/components/bill-correction-list.tsx";
import { ErrorReportSection } from "#src/features/error-reports/client/components/error-report-section.tsx";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { ThemeTags } from "#src/features/themes/client/components/theme-list.tsx";
import type { BillPageData } from "../../server/services/public-bill-pages.ts";
import { glossaryTermForBillKind } from "../../shared/utils/bill-glossary-terms.ts";
import {
  BILL_KIND_LABELS,
  BILL_RESULT_LABELS,
  BILL_SUBMITTER_LABELS,
} from "../../shared/utils/bill-labels.ts";
import { describeBillStatus } from "../../shared/utils/describe-bill-status.ts";
import { billHref, sessionHref } from "../../shared/utils/public-paths.ts";
import { BillStatusBadge } from "./bill-status-badge.tsx";
import { DeliberationProgress } from "./deliberation-progress.tsx";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3.5 sm:grid-cols-[9rem_1fr]">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * 議案の詳細のページの中身。公開ページと、プレビューのページで使う。
 * 件名の下にテーマ（あれば。テーマのページへのリンク）を出し、
 * 解説（あれば）・訂正（あれば）・基本情報・審議の流れ・出典の順に並べる。
 * 解説のない議案は、基本情報だけで成り立つ。
 * 公開ページでは、最後に「AI に質問する」の欄（showChat。公開している解説があり、LLM の
 * キーがあるときだけ）、AI インタビューの入口（showInterview。管理者が開いていて、サイト
 * 全体で受け付けているときだけ）、AI インタビューのレポートへのリンク（showInterviewReport。
 * レポートを公開しているときだけ）と「誤りを知らせる」のフォーム（showErrorReport）を出す。
 * プレビューは公開していない議案なので、どれも出さない（質問も声も報告も受け付けない）。
 *
 * 組み立ては本家の議案のページに寄せている。件名・状況・テーマを白い大きなカードに
 * まとめ、その下の節は、見出しを地の上に、中身を白いカードに置く。
 */
export function BillDetailView({
  session,
  bill,
  progress,
  explanations,
  corrections,
  themes,
  showErrorReport = false,
  showChat = false,
  showInterview = false,
  showInterviewReport = false,
}: BillPageData & {
  showErrorReport?: boolean;
  showChat?: boolean;
  showInterview?: boolean;
  showInterviewReport?: boolean;
}) {
  const kindTerm = glossaryTermForBillKind(bill.kind, bill.title);
  const hasUnrecordedStage = progress.some(
    (stage) => stage.state === "not_recorded"
  );
  return (
    <article className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: bill.numberLabel },
          ]}
        />
        <div className="space-y-4 rounded-3xl bg-surface p-5 sm:p-7">
          <p className="flex flex-wrap gap-x-2 text-sm text-ink-muted">
            <span>{session.name}</span>
            <span className="font-bold text-ink">{bill.numberLabel}</span>
            <span aria-hidden="true">・</span>
            <span>{BILL_KIND_LABELS[bill.kind]}</span>
          </p>
          <h1 className="text-2xl leading-snug font-bold sm:text-title">
            {bill.title}
          </h1>
          <div className="space-y-2 rounded-xl bg-surface-muted p-4">
            <BillStatusBadge
              status={bill.status}
              result={bill.result}
              size="md"
            />
            <p className="leading-relaxed">
              {describeBillStatus(bill, bill.status, session)}
            </p>
          </div>
          {themes.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm font-bold text-ink-muted">テーマ</p>
              <ThemeTags themes={themes} label="この議案のテーマ" />
            </div>
          )}
        </div>
      </div>

      {explanations && <BillExplanationSection panels={explanations} />}

      {corrections.length > 0 && (
        <BillCorrectionList corrections={corrections} />
      )}

      <section aria-labelledby="bill-facts" className="space-y-4">
        <h2 id="bill-facts" className="text-xl font-bold">
          この議案について
        </h2>
        <dl className="divide-y divide-line rounded-2xl bg-surface px-5">
          <Fact label="番号">
            <GlossaryTerm term={bill.numberLabel} />
          </Fact>
          <Fact label="種類">
            {kindTerm ? (
              <GlossaryTerm term={kindTerm}>
                {BILL_KIND_LABELS[bill.kind]}
              </GlossaryTerm>
            ) : (
              BILL_KIND_LABELS[bill.kind]
            )}
          </Fact>
          <Fact label="提出者">
            {BILL_SUBMITTER_LABELS[bill.submitter]}
            {bill.submittingCommittee && `（${bill.submittingCommittee}）`}
          </Fact>
          <Fact label="会期">
            <Link
              href={sessionHref(session.slug)}
              className="text-primary underline underline-offset-4"
            >
              {session.name}
            </Link>
          </Fact>
          {bill.introducedOn && (
            <Fact label="上程日">{formatJapaneseDate(bill.introducedOn)}</Fact>
          )}
          <Fact label="議決の結果">
            {bill.result ? (
              <>
                <strong>
                  <GlossaryTerm term={BILL_RESULT_LABELS[bill.result]} />
                </strong>
                {bill.decidedOn && `（${formatJapaneseDate(bill.decidedOn)}）`}
              </>
            ) : bill.status === "reported" ? (
              "採決なし（報告）"
            ) : (
              "まだありません"
            )}
          </Fact>
        </dl>
      </section>

      <section aria-labelledby="bill-progress" className="space-y-4">
        <h2 id="bill-progress" className="text-xl font-bold">
          審議の流れ
        </h2>
        <div className="space-y-4 rounded-2xl bg-surface p-5 sm:p-6">
          <DeliberationProgress stages={progress} />
          {hasUnrecordedStage && (
            <p className="text-sm leading-relaxed text-ink-muted">
              「記録なし」は、県議会のサイトの一覧から日付を確かめられなかった段階です。意見書のように、委員会への付託を省いて本会議で決める議案もあります。
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="bill-source" className="space-y-4">
        <h2 id="bill-source" className="text-xl font-bold">
          出典
        </h2>
        <div className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6">
          <p className="leading-relaxed">
            このページの番号・件名・日付・議決の結果は、長野県議会が公表しているものをまとめたものです。議案の本文や説明の資料は、県議会のサイトで見られます。
          </p>
          <p>
            <a
              href={bill.sourceUrl}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトで、この議案が載っているページを見る
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </p>
          {bill.updatedOn && (
            <p className="text-sm text-ink-muted">
              このページの情報の更新日: {formatJapaneseDate(bill.updatedOn)}
            </p>
          )}
        </div>
      </section>

      {showChat && explanations && (
        <BillChatSection pagePath={billHref(session.slug, bill.slug)} />
      )}

      {showInterview && explanations && (
        <InterviewEntrance sessionSlug={session.slug} billSlug={bill.slug} />
      )}

      {showInterviewReport && (
        <InterviewReportLink sessionSlug={session.slug} billSlug={bill.slug} />
      )}

      {showErrorReport && (
        <ErrorReportSection pagePath={billHref(session.slug, bill.slug)} />
      )}

      <p>
        <Link
          href={sessionHref(session.slug)}
          className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}の議案の一覧へ
        </Link>
      </p>
    </article>
  );
}
