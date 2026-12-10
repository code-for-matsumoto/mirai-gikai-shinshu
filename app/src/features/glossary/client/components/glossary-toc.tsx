import { GLOSSARY_INTRO_ANCHOR } from "../../shared/types/glossary.ts";
import type { GlossaryGroup } from "../../shared/utils/group-glossary-entries.ts";

/** ページ内の目次。入門と、区分ごとの語へのリンクを並べる。 */
export function GlossaryToc({ groups }: { groups: GlossaryGroup[] }) {
  return (
    <nav
      aria-labelledby="glossary-toc-heading"
      className="space-y-4 rounded-lg border border-line bg-surface-muted p-4"
    >
      <h2 id="glossary-toc-heading" className="text-lg font-bold">
        目次
      </h2>
      <p>
        <a
          href={`#${GLOSSARY_INTRO_ANCHOR}`}
          className="text-primary underline underline-offset-4"
        >
          県議会のしくみ（入門）
        </a>
      </p>
      {groups.map(({ category, entries }) => (
        <div key={category.id} className="space-y-2">
          <p className="font-bold">
            <a
              href={`#${category.id}`}
              className="text-primary underline underline-offset-4"
            >
              {category.label}
            </a>
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {entries.map((entry) => (
              <li key={entry.slug}>
                <a
                  href={`#${entry.slug}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {entry.term}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
