import type { GlossaryEntry } from "../../shared/types/glossary.ts";
import { findGlossaryEntryBySlug } from "../../shared/utils/find-glossary-entry.ts";
import type { GlossaryGroup } from "../../shared/utils/group-glossary-entries.ts";

/** 区分ひとつ分の節。見出しは h2、語は h3。 */
export function GlossarySection({ group }: { group: GlossaryGroup }) {
  const { category, entries } = group;
  const headingId = `${category.id}-heading`;
  return (
    <section
      id={category.id}
      aria-labelledby={headingId}
      className="scroll-mt-4 space-y-4"
    >
      <div className="space-y-2">
        <h2 id={headingId} className="text-xl font-bold">
          {category.label}
        </h2>
        <p className="text-ink-muted">{category.lead}</p>
      </div>
      <div className="divide-y divide-line border-y border-line">
        {entries.map((entry) => (
          <GlossaryEntryItem key={entry.slug} entry={entry} />
        ))}
      </div>
    </section>
  );
}

function GlossaryEntryItem({ entry }: { entry: GlossaryEntry }) {
  const related = (entry.related ?? []).flatMap((slug) => {
    const target = findGlossaryEntryBySlug(slug);
    return target ? [target] : [];
  });
  return (
    <article
      id={entry.slug}
      aria-labelledby={`${entry.slug}-term`}
      className="scroll-mt-4 space-y-2 py-4 target:bg-surface-muted"
    >
      <h3 id={`${entry.slug}-term`} className="text-lg font-bold">
        {entry.term}
        <span className="ml-2 text-sm font-normal text-ink-muted">
          {entry.reading}
        </span>
      </h3>
      {entry.aliases && entry.aliases.length > 0 && (
        <p className="text-sm text-ink-muted">
          ほかの言い方: {entry.aliases.join("、")}
        </p>
      )}
      <p>{entry.description}</p>
      {related.length > 0 && (
        <p className="text-sm">
          <span className="text-ink-muted">関連する言葉: </span>
          {related.map((target, index) => (
            <span key={target.slug}>
              {index > 0 && "、"}
              <a
                href={`#${target.slug}`}
                className="text-primary underline underline-offset-4"
              >
                {target.term}
              </a>
            </span>
          ))}
        </p>
      )}
    </article>
  );
}
