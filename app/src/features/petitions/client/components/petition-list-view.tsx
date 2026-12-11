import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { sessionHref } from "#src/features/bills/shared/utils/public-paths.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type {
  PetitionListItem,
  PetitionListPageData,
} from "../../server/services/public-petition-pages.ts";
import { PETITION_KINDS } from "../../shared/types/petition-values.ts";
import { petitionHref } from "../../shared/utils/petition-hrefs.ts";
import { PETITION_KIND_LABELS } from "../../shared/utils/petition-labels.ts";
import { PetitionPrivacyNote } from "./petition-privacy-note.tsx";
import { PetitionResultBadge } from "./petition-result-badge.tsx";
import { PetitionSources } from "./petition-sources.tsx";

function PetitionListRow({
  sessionSlug,
  petition,
}: {
  sessionSlug: string;
  petition: PetitionListItem;
}) {
  return (
    <li className="py-4 sm:flex sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
          <span className="font-bold text-ink">{petition.numberLabel}</span>
          {petition.committeeName && (
            <>
              <span aria-hidden="true">・</span>
              <span>{petition.committeeName}</span>
            </>
          )}
        </p>
        <Link
          href={petitionHref(sessionSlug, petition.slug)}
          className="block font-bold leading-snug text-primary underline-offset-4 hover:underline"
        >
          {/* 同じような件名が並ぶので、読み上げでは番号も読む。 */}
          <span className="sr-only">{petition.numberLabel} </span>
          {petition.title}
        </Link>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:mt-0 sm:shrink-0 sm:flex-col sm:items-end">
        <PetitionResultBadge result={petition.result} />
        {petition.decidedOn && (
          <span className="whitespace-nowrap text-sm text-ink-muted">
            {formatJapaneseDate(petition.decidedOn)}
          </span>
        )}
      </div>
    </li>
  );
}

/** 会期の請願・陳情の一覧のページの中身。区分（請願・陳情）ごとに見出しを付ける。 */
export function PetitionListView({
  session,
  petitions,
  sources,
}: PetitionListPageData) {
  const groups = PETITION_KINDS.map((kind) => ({
    kind,
    items: petitions.filter((petition) => petition.kind === kind),
  })).filter((group) => group.items.length > 0);
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: "請願・陳情" },
          ]}
        />
        <div className="space-y-3">
          <h1 className="text-2xl font-bold sm:text-title">
            {session.name}の請願・陳情
          </h1>
          <p className="leading-relaxed">
            県政への要望として議会に出された
            <GlossaryTerm term="請願" />と
            <GlossaryTerm term="陳情" />
            のうち、この会期に
            <GlossaryTerm term="付託" />
            されたものです。受理番号の順に並べています。件名を選ぶと、審査の結果を見られます。
          </p>
          <PetitionPrivacyNote />
        </div>
      </div>

      <div className="space-y-8">
        {groups.map((group) => (
          <section
            key={group.kind}
            aria-labelledby={`petitions-${group.kind}`}
            className="space-y-1"
          >
            <h2
              id={`petitions-${group.kind}`}
              className="flex items-baseline gap-2 border-b-2 border-primary pb-1 text-lg font-bold"
            >
              {PETITION_KIND_LABELS[group.kind]}
              <span className="text-sm font-normal text-ink-muted">
                {group.items.length}件
              </span>
            </h2>
            <ul className="divide-y divide-line">
              {group.items.map((petition) => (
                <PetitionListRow
                  key={petition.slug}
                  sessionSlug={session.slug}
                  petition={petition}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <PetitionSources sources={sources} />

      <p>
        <Link
          href={sessionHref(session.slug)}
          className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}のページへ
        </Link>
      </p>
    </div>
  );
}
