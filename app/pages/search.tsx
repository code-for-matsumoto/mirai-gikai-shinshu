import { Link } from "@void/react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { BillCard } from "#src/features/bills/client/components/bill-card.tsx";
import { SearchForm } from "#src/features/search/client/components/search-form.tsx";
import { ThemeButtons } from "#src/features/themes/client/components/theme-list.tsx";
import type { Props } from "./search.server.ts";

function ThemeSuggestions({ themes }: { themes: Props["themes"] }) {
  if (themes.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="search-themes" className="space-y-3">
      <h2 id="search-themes" className="text-xl font-bold">
        テーマから探す
      </h2>
      <ThemeButtons themes={themes} />
    </section>
  );
}

export default function SearchPage({ query, results, hasMore, themes }: Props) {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "トップ", href: "/" }, { label: "議案を探す" }]}
        />
        <h1 className="text-2xl font-bold sm:text-title">
          {query ? `「${query}」の検索結果` : "議案を探す"}
        </h1>
        <SearchForm defaultValue={query ?? ""} />
      </div>

      {query === null ? (
        <div className="space-y-2 leading-relaxed">
          <p>
            探したいことばを入れてください。「予算」「子ども」「除雪」のような短いことばでも探せます。
          </p>
          <p className="text-sm text-ink-muted">
            空白で区切って、いくつかのことばを入れると、すべてを含む議案を出します。
          </p>
        </div>
      ) : (
        <section aria-labelledby="search-results" className="space-y-4">
          <h2 id="search-results" className="text-xl font-bold">
            {results.length === 0
              ? "見つかりませんでした"
              : hasMore
                ? `${results.length}件以上見つかりました`
                : `${results.length}件見つかりました`}
          </h2>
          {results.length === 0 ? (
            <div className="space-y-2 leading-relaxed">
              <p>
                「{query}
                」を含む議案は、件名と、公開している解説の中にありませんでした。
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>ことばを短くするか、別の言い方で試してください。</li>
                <li>
                  いくつかのことばを入れたときは、ことばを減らしてください。
                </li>
                <li>
                  下のテーマや、
                  <Link
                    href="/sessions"
                    className="text-primary underline underline-offset-4"
                  >
                    定例会・臨時会の一覧
                  </Link>
                  からも探せます。
                </li>
              </ul>
            </div>
          ) : (
            <>
              <ul className="grid gap-4">
                {results.map((card) => (
                  <li key={`${card.session.slug}-${card.bill.slug}`}>
                    <BillCard card={card} />
                  </li>
                ))}
              </ul>
              {hasMore && (
                <p className="text-sm text-ink-muted">
                  新しい会期の議案から{results.length}
                  件を出しています。ことばを足すと、絞り込めます。
                </p>
              )}
            </>
          )}
        </section>
      )}

      <ThemeSuggestions themes={themes} />
    </div>
  );
}
