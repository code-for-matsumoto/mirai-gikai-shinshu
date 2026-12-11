import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { sessionHref } from "#src/features/bills/shared/utils/public-paths.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type { PetitionPageData } from "../../server/services/public-petition-pages.ts";
import { describePetitionResult } from "../../shared/utils/describe-petition-result.ts";
import { petitionListHref } from "../../shared/utils/petition-hrefs.ts";
import {
  PETITION_KIND_LABELS,
  PETITION_PENDING_LABEL,
  PETITION_RESULT_LABELS,
} from "../../shared/utils/petition-labels.ts";
import { PetitionPrivacyNote } from "./petition-privacy-note.tsx";
import { PetitionResultBadge } from "./petition-result-badge.tsx";
import { PetitionSources } from "./petition-sources.tsx";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3 sm:grid-cols-[9rem_1fr]">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * 請願・陳情の1件のページの中身。件名・審査の結果・基本情報・出典の順に並べる。
 * 請願・陳情の本文（願意）は転載せず、件名と結果だけを載せる。
 */
export function PetitionDetailView({
  session,
  petition,
  source,
}: PetitionPageData) {
  const kindLabel = PETITION_KIND_LABELS[petition.kind];
  const listHref = petitionListHref(session.slug);
  return (
    <article className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: "請願・陳情", href: listHref },
            { label: petition.numberLabel },
          ]}
        />
        <div className="space-y-3">
          <p className="flex flex-wrap gap-x-2 text-sm text-ink-muted">
            <span>{session.name}</span>
            <span className="font-bold text-ink">{petition.numberLabel}</span>
            <span aria-hidden="true">・</span>
            <span>{kindLabel}</span>
          </p>
          <h1 className="text-2xl leading-snug font-bold sm:text-title">
            {petition.title}
          </h1>
          <div className="space-y-2 rounded-xl bg-surface p-4">
            <PetitionResultBadge result={petition.result} size="md" />
            <p className="leading-relaxed">
              {describePetitionResult(petition)}
            </p>
          </div>
        </div>
      </div>

      <section aria-labelledby="petition-facts" className="space-y-2">
        <h2 id="petition-facts" className="text-xl font-bold">
          この{kindLabel}について
        </h2>
        <dl className="divide-y divide-line border-y border-line">
          <Fact label="受理番号">
            <GlossaryTerm term={petition.numberLabel} />
          </Fact>
          <Fact label="区分">
            <GlossaryTerm term={kindLabel} />
          </Fact>
          <Fact label="付託された会期">
            <Link
              href={sessionHref(session.slug)}
              className="text-primary underline underline-offset-4"
            >
              {session.name}
            </Link>
          </Fact>
          {petition.committeeName && (
            <Fact label="付託された委員会">{petition.committeeName}</Fact>
          )}
          <Fact label="審査の結果">
            {petition.result ? (
              <>
                <strong>
                  <GlossaryTerm
                    term={PETITION_RESULT_LABELS[petition.result]}
                  />
                </strong>
                {petition.decidedOn &&
                  `（${formatJapaneseDate(petition.decidedOn)}）`}
              </>
            ) : (
              PETITION_PENDING_LABEL
            )}
          </Fact>
        </dl>
        <PetitionPrivacyNote />
      </section>

      <PetitionSources sources={[source]} updatedOn={petition.updatedOn} />

      <p>
        <Link
          href={listHref}
          className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}の請願・陳情の一覧へ
        </Link>
      </p>
    </article>
  );
}
