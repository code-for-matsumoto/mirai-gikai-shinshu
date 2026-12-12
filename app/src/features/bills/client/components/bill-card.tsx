import { Link } from "@void/react";
import { ThemeTags } from "#src/features/themes/client/components/theme-list.tsx";
import type { BillCard as BillCardData } from "../../server/services/bill-cards.ts";
import { BILL_KIND_LABELS } from "../../shared/utils/bill-labels.ts";
import { billHref } from "../../shared/utils/public-paths.ts";
import { BillStatusBadge } from "./bill-status-badge.tsx";

/**
 * 議案のカード（トップの「注目の議案」と検索の結果）。
 * 会期・番号・種類、件名、いまの状況、公開している解説の見出しと要約（あれば）、テーマ。
 * 解説の見出しと要約は、ヘッダーの「くわしく」のスイッチで、くわしい解説のものに替わる。
 * 本家の議案のカードに寄せて、白い面に濃い枠と大きめの角丸、大きめの件名にする。
 * カードのどこを押しても議案のページに移る（件名のリンクを link-stretched で広げる）。
 * 見出しの階層は、置く場所に合わせて headingLevel で決める。
 */
export function BillCard({
  card,
  headingLevel = 3,
}: {
  card: BillCardData;
  headingLevel?: 2 | 3;
}) {
  const { session, bill, explanation, detailedExplanation, themes } = card;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="relative flex h-full flex-col gap-3 rounded-2xl border border-ink bg-surface p-5 hover:bg-canvas sm:p-6">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
        <span>{session.name}</span>
        <span className="font-bold text-ink">{bill.numberLabel}</span>
        <span aria-hidden="true">・</span>
        <span>{BILL_KIND_LABELS[bill.kind]}</span>
      </p>
      <Heading className="text-xl leading-snug font-bold sm:text-2xl sm:leading-snug">
        <Link
          href={billHref(session.slug, bill.slug)}
          className="link-stretched text-ink underline-offset-4 hover:underline"
        >
          {/* 同じ件名の議案が並ぶことがあるので、読み上げでは番号も読む。 */}
          <span className="sr-only">{bill.numberLabel} </span>
          {bill.title}
        </Link>
      </Heading>
      <div>
        <BillStatusBadge status={bill.status} result={bill.result} />
      </div>
      {explanation && (
        <div
          className={`space-y-1 ${
            detailedExplanation
              ? "[html:has(#explanation-detailed:checked)_&]:hidden"
              : ""
          }`}
        >
          <p className="font-bold leading-snug">{explanation.headline}</p>
          <p className="text-sm leading-relaxed">{explanation.summary}</p>
        </div>
      )}
      {/* ヘッダーの「くわしく」をオンにしたときだけ、くわしい解説の見出しと要約に替える。 */}
      {detailedExplanation && (
        <div className="hidden space-y-1 [html:has(#explanation-detailed:checked)_&]:block">
          <p className="font-bold leading-snug">
            {detailedExplanation.headline}
          </p>
          <p className="text-sm leading-relaxed">
            {detailedExplanation.summary}
          </p>
        </div>
      )}
      <div className="mt-auto">
        <ThemeTags themes={themes} label={`${bill.numberLabel}のテーマ`} />
      </div>
    </article>
  );
}
