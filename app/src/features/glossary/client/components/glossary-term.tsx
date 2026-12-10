import { Link } from "@void/react";
import type { ReactNode } from "react";
import {
  findGlossaryEntry,
  glossaryEntryHref,
} from "../../shared/utils/find-glossary-entry.ts";

type GlossaryTermProps = {
  /** 用語集で引く語。「継続審査」のような語のほか、「報第3号」のような番号も渡せる。 */
  term: string;
  /** 表示する文字。省くと term をそのまま出す。 */
  children?: ReactNode;
};

/**
 * 語を、用語集の該当する項目へのリンクにする。
 * 用語集にない語のときは、リンクにせず文字だけを出す。
 *
 * 例: <GlossaryTerm term="継続審査" />、<GlossaryTerm term="報第3号" />
 */
export function GlossaryTerm({ term, children }: GlossaryTermProps) {
  const label = children ?? term;
  const entry = findGlossaryEntry(term);
  if (!entry) {
    return <>{label}</>;
  }
  return (
    <Link
      href={glossaryEntryHref(entry)}
      className="text-primary underline decoration-dotted underline-offset-4 hover:decoration-solid"
    >
      {label}
    </Link>
  );
}
