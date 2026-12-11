import type { ReactNode } from "react";
import {
  PageToc,
  ProseList,
  ProseListItem,
  ProseParagraph,
  ProseSection,
  ProseSubsection,
} from "#src/components/ui/prose.tsx";
import { RichTextContent } from "#src/components/ui/rich-text.tsx";
import { LEGAL_PAGES_ARE_DRAFT } from "../../shared/data/policy-status.ts";
import type {
  PolicyBlock,
  PolicyDocument,
} from "../../shared/types/policy-document.ts";
import { DraftNotice, TentativeMark } from "./draft-notice.tsx";

/** 文面のデータ（PolicyDocument）に含まれない節。訂正の一覧などに使う。 */
export type ExtraPolicySection = {
  id: string;
  heading: string;
  content: ReactNode;
};

/**
 * 規約・方針のページ1つ分を表示する。
 * 案の表示、h1 と要約、目次、節（h2）の順に並べる。
 * leadingSections は、文面の節より前に出す。
 */
export function PolicyDocumentView({
  document,
  leadingSections = [],
}: {
  document: PolicyDocument;
  leadingSections?: readonly ExtraPolicySection[];
}) {
  const tocItems = [...leadingSections, ...document.sections].map(
    ({ id, heading }) => ({ id, label: heading })
  );
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        {LEGAL_PAGES_ARE_DRAFT && <DraftNotice />}
        <h1 className="text-2xl font-bold sm:text-title">{document.title}</h1>
        <PolicyBlocks blocks={document.lead} />
      </div>

      <PageToc items={tocItems} />

      {leadingSections.map((section) => (
        <ProseSection
          key={section.id}
          id={section.id}
          heading={section.heading}
        >
          {section.content}
        </ProseSection>
      ))}

      {document.sections.map((section) => (
        <ProseSection
          key={section.id}
          id={section.id}
          heading={section.heading}
        >
          <PolicyBlocks blocks={section.blocks} />
          {section.subsections?.map((subsection) => (
            <ProseSubsection
              key={subsection.heading}
              heading={subsection.heading}
            >
              <PolicyBlocks blocks={subsection.blocks} />
            </ProseSubsection>
          ))}
        </ProseSection>
      ))}
    </div>
  );
}

function PolicyBlocks({ blocks }: { blocks: readonly PolicyBlock[] }) {
  return (
    <>
      {blocks.map((block, index) => (
        // 文面の並びは変わらないので、位置をキーにしてよい。
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
        <PolicyBlockItem key={index} block={block} />
      ))}
    </>
  );
}

/** かたまり1つ。決まっていない内容には、案の間だけ「確認中」の印を付ける。 */
function PolicyBlockItem({ block }: { block: PolicyBlock }) {
  const content = <PolicyBlockContent block={block} />;
  if (LEGAL_PAGES_ARE_DRAFT && block.tentative) {
    return <TentativeMark>{content}</TentativeMark>;
  }
  return content;
}

function PolicyBlockContent({ block }: { block: PolicyBlock }) {
  if (block.type === "paragraph") {
    return (
      <ProseParagraph>
        <RichTextContent text={block.text} />
      </ProseParagraph>
    );
  }
  return (
    <ProseList ordered={block.ordered}>
      {block.items.map((item, index) => (
        // 文面の並びは変わらないので、位置をキーにしてよい。
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
        <ProseListItem key={index}>
          <RichTextContent text={item} />
        </ProseListItem>
      ))}
    </ProseList>
  );
}
