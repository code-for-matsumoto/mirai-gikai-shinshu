import type {
  MarkdownBlock,
  MarkdownInline,
  MarkdownTableAlign,
} from "../../shared/utils/explanation-markdown.ts";

/*
 * 解説の本文（parseExplanationMarkdown で作った木）を描く。
 * 木には、決めた種類の要素しか入っていない。文字はすべて React が文字として描くので、
 * 本文に HTML を書いても、要素にはならない。
 * 要素の並びは本文が変わらない限り変わらないので、位置をキーにする。
 */

const linkClass = "text-primary underline underline-offset-4";

function Inlines({ items }: { items: readonly MarkdownInline[] }) {
  return (
    <>
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
        <Inline key={index} item={item} />
      ))}
    </>
  );
}

function Inline({ item }: { item: MarkdownInline }) {
  switch (item.type) {
    case "text":
      return <>{item.value}</>;
    case "strong":
      return (
        <strong>
          <Inlines items={item.children} />
        </strong>
      );
    case "emphasis":
      return (
        <em>
          <Inlines items={item.children} />
        </em>
      );
    case "code":
      return (
        <code className="rounded bg-surface-muted px-1 text-sm">
          {item.value}
        </code>
      );
    case "break":
      return <br />;
    case "link":
      return (
        <a href={item.href} className={linkClass}>
          <Inlines items={item.children} />
        </a>
      );
  }
}

const ALIGN_CLASS: Record<Exclude<MarkdownTableAlign, null>, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function alignClass(align: MarkdownTableAlign | undefined): string {
  return align ? ALIGN_CLASS[align] : "text-left";
}

function Block({ block }: { block: MarkdownBlock }) {
  switch (block.type) {
    case "heading":
      return block.level === 4 ? (
        <h4 className="pt-2 text-lg font-bold">
          <Inlines items={block.children} />
        </h4>
      ) : (
        <h5 className="pt-1 font-bold">
          <Inlines items={block.children} />
        </h5>
      );
    case "paragraph":
      return (
        <p className="leading-relaxed">
          <Inlines items={block.children} />
        </p>
      );
    case "list": {
      const items = block.items.map((children, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
        <li key={index} className="space-y-2">
          <Blocks blocks={children} />
        </li>
      ));
      return block.ordered ? (
        <ol
          start={block.start ?? undefined}
          className="list-decimal space-y-2 pl-6 leading-relaxed"
        >
          {items}
        </ol>
      ) : (
        <ul className="list-disc space-y-2 pl-6 leading-relaxed">{items}</ul>
      );
    }
    case "blockquote":
      return (
        <blockquote className="space-y-3 border-l-4 border-line pl-4 text-ink-muted">
          <Blocks blocks={block.children} />
        </blockquote>
      );
    case "table":
      return (
        // 狭い画面では、表だけを横に動かせるようにする。
        // キーボードでも動かせるよう、枠にフォーカスできるようにする。
        <section
          className="overflow-x-auto"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: 横に動かす表をキーボードで動かすため
          tabIndex={0}
          aria-label="表"
        >
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                {block.head.map((cell, index) => (
                  <th
                    // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
                    key={index}
                    scope="col"
                    className={`border border-line bg-surface-muted px-2 py-1 font-bold ${alignClass(block.align[index])}`}
                  >
                    <Inlines items={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
                <tr key={rowIndex}>
                  {row.map((cell, index) => (
                    <td
                      // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
                      key={index}
                      className={`border border-line px-2 py-1 ${alignClass(block.align[index])}`}
                    >
                      <Inlines items={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );
    case "rule":
      return <hr className="border-line" />;
    case "code":
      return (
        <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-sm">
          <code>{block.value}</code>
        </pre>
      );
  }
}

function Blocks({ blocks }: { blocks: readonly MarkdownBlock[] }) {
  return (
    <>
      {blocks.map((block, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは本文で決まり、変わらない
        <Block key={index} block={block} />
      ))}
    </>
  );
}

/** 解説の本文。 */
export function MarkdownContent({
  blocks,
}: {
  blocks: readonly MarkdownBlock[];
}) {
  return (
    <div className="space-y-4 break-words">
      <Blocks blocks={blocks} />
    </div>
  );
}
