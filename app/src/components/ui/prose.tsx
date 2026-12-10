import type { ReactNode } from "react";

/*
 * 長い文章のページ（規約・方針など）の見出し・段落・リスト。
 * ページごとに書き方がばらつかないよう、ここの部品で組む。
 * 見出しは、ページの h1 の下に h2（ProseSection）、その下に h3（ProseSubsection）。
 */

/** h2 の見出しを持つ節。id はページ内リンク（#id）の行き先になる。 */
export function ProseSection({
  id,
  heading,
  children,
}: {
  id: string;
  heading: ReactNode;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-4">
      <h2 id={headingId} className="mb-3 text-xl font-bold">
        {heading}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** h3 の見出しを持つ小さな節。 */
export function ProseSubsection({
  heading,
  children,
}: {
  heading: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-base font-bold">{heading}</h3>
      {children}
    </div>
  );
}

export function ProseParagraph({ children }: { children: ReactNode }) {
  return <p className="leading-relaxed">{children}</p>;
}

/** 箇条書き。ordered で番号付きにする。中身は ProseListItem を並べる。 */
export function ProseList({
  ordered = false,
  children,
}: {
  ordered?: boolean;
  children: ReactNode;
}) {
  const className = `${ordered ? "list-decimal" : "list-disc"} space-y-2 pl-6 leading-relaxed`;
  return ordered ? (
    <ol className={className}>{children}</ol>
  ) : (
    <ul className={className}>{children}</ul>
  );
}

export function ProseListItem({ children }: { children: ReactNode }) {
  return <li>{children}</li>;
}

export type PageTocItem = { id: string; label: string };

/** ページ内の目次。節（ProseSection）の id へのリンクを並べる。 */
export function PageToc({ items }: { items: readonly PageTocItem[] }) {
  return (
    <nav
      aria-labelledby="page-toc-heading"
      className="space-y-2 rounded-lg border border-line bg-surface-muted p-4"
    >
      <h2 id="page-toc-heading" className="font-bold">
        目次
      </h2>
      <ul className="list-disc space-y-1 pl-6">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
