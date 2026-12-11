import { GlossaryIntro } from "#src/features/glossary/client/components/glossary-intro.tsx";
import { GlossarySection } from "#src/features/glossary/client/components/glossary-section.tsx";
import { GlossaryToc } from "#src/features/glossary/client/components/glossary-toc.tsx";
import { GLOSSARY_ENTRIES } from "#src/features/glossary/shared/data/glossary-entries.ts";
import { GLOSSARY_INTRO_ANCHOR } from "#src/features/glossary/shared/types/glossary.ts";
import { groupGlossaryEntries } from "#src/features/glossary/shared/utils/group-glossary-entries.ts";
import { NAGANO_ASSEMBLY_URL } from "#src/lib/site.ts";

const groups = groupGlossaryEntries(GLOSSARY_ENTRIES);

export default function GlossaryPage() {
  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold sm:text-title">議会の用語集</h1>
        <p>
          県議会の議案や審議に出てくる言葉を、なるべくやさしく解説します。はじめに、県議会のしくみをかんたんに紹介します。
        </p>
        <p className="text-sm text-ink-muted">
          解説は、制度のしくみをこのサイトの運営者が書き直したものです。正式な内容は、
          <a className="text-primary underline" href={NAGANO_ASSEMBLY_URL}>
            長野県議会のサイト
          </a>
          で確かめてください。
        </p>
      </div>

      <GlossaryToc groups={groups} />

      <section
        id={GLOSSARY_INTRO_ANCHOR}
        aria-labelledby={`${GLOSSARY_INTRO_ANCHOR}-heading`}
        className="scroll-mt-4 space-y-4"
      >
        <h2
          id={`${GLOSSARY_INTRO_ANCHOR}-heading`}
          className="text-xl font-bold"
        >
          県議会のしくみ（入門）
        </h2>
        <GlossaryIntro />
      </section>

      {groups.map((group) => (
        <GlossarySection key={group.category.id} group={group} />
      ))}
    </div>
  );
}
