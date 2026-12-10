import { ExternalLink } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { ISSUES_URL } from "#src/lib/site.ts";
import type { PetitionSource } from "../../server/services/public-petition-pages.ts";

/** 出典の節。県議会サイトのページへのリンクと、最終確認日。 */
export function PetitionSources({
  sources,
  updatedOn,
}: {
  sources: PetitionSource[];
  /** 1件のページでは、このサイトで情報を最後に更新した日も出す。 */
  updatedOn?: string | null;
}) {
  return (
    <section aria-labelledby="petition-source" className="space-y-3">
      <h2 id="petition-source" className="text-xl font-bold">
        出典
      </h2>
      <p className="leading-relaxed">
        受理番号・件名・審査の結果・日付は、長野県議会が公表しているものをまとめたものです。請願・陳情の扱いの詳しい経過は、県議会のサイトで見られます。
      </p>
      <ul className="space-y-2">
        {sources.map((source, index) => (
          <li key={source.url} className="space-y-1">
            <a
              href={source.url}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトの、請願・陳情の審査結果のページ
              {sources.length > 1 && `（${index + 1}）`}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            {source.lastConfirmedOn && (
              <p className="text-sm text-ink-muted">
                最終確認日: {formatJapaneseDate(source.lastConfirmedOn)}
              </p>
            )}
          </li>
        ))}
      </ul>
      {updatedOn && (
        <p className="text-sm text-ink-muted">
          このページの情報の更新日: {formatJapaneseDate(updatedOn)}
        </p>
      )}
      <p className="text-sm text-ink-muted">
        内容に誤りを見つけたら、
        <a
          href={ISSUES_URL}
          className="text-primary underline underline-offset-4"
        >
          GitHub の Issue
        </a>
        でお知らせください。
      </p>
    </section>
  );
}
