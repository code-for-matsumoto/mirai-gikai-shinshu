import { GLOSSARY_ENTRIES } from "../data/glossary-entries.ts";
import type { GlossaryEntry, GlossaryNumberPrefix } from "../types/glossary.ts";

/** 用語集のページの URL。 */
export const GLOSSARY_PATH = "/glossary";

/**
 * 「報第3号」「議 第12号」「第Ｎ号」のような番号。頭の字で区分を見分ける。
 * 県議会のサイトには「委 第2号」のように空白が入ることがあるので、空白は先に取り除く。
 */
const NUMBER_PATTERN = /^(報|議|委|請|陳)?第(?:\d+|N)号$/;

/** 全角の英数字をそろえ、空白を取り除く。 */
export function normalizeGlossaryWord(word: string): string {
  return word.normalize("NFKC").replace(/\s+/g, "");
}

/**
 * 語や番号から、用語集の項目を引く。
 * 見出しの語・別の言い方のほか、「第5号」「報第2号」のような番号も、その区分の項目を返す。
 * 知らない語のときは undefined を返す。
 */
export function findGlossaryEntry(
  word: string,
  entries: readonly GlossaryEntry[] = GLOSSARY_ENTRIES
): GlossaryEntry | undefined {
  const normalized = normalizeGlossaryWord(word);
  if (normalized === "") {
    return undefined;
  }

  const byWord = entries.find(
    (entry) =>
      normalizeGlossaryWord(entry.term) === normalized ||
      entry.aliases?.some(
        (alias) => normalizeGlossaryWord(alias) === normalized
      )
  );
  if (byWord) {
    return byWord;
  }

  const match = NUMBER_PATTERN.exec(normalized);
  if (match) {
    const prefix = (match[1] ?? "") as GlossaryNumberPrefix;
    return entries.find((entry) => entry.numberPrefix === prefix);
  }
  return undefined;
}

/** slug から用語集の項目を引く。ないときは undefined。 */
export function findGlossaryEntryBySlug(
  slug: string,
  entries: readonly GlossaryEntry[] = GLOSSARY_ENTRIES
): GlossaryEntry | undefined {
  return entries.find((entry) => entry.slug === slug);
}

/** 用語集の項目へのリンク先（/glossary#<slug>）。 */
export function glossaryEntryHref(entry: GlossaryEntry): `/glossary#${string}` {
  return `${GLOSSARY_PATH}#${entry.slug}`;
}
