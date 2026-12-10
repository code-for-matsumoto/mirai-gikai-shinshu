import { GLOSSARY_CATEGORIES, type GlossaryEntry } from "../types/glossary.ts";

export type GlossaryCategory = (typeof GLOSSARY_CATEGORIES)[number];

export type GlossaryGroup = {
  category: GlossaryCategory;
  entries: GlossaryEntry[];
};

/**
 * 項目を区分ごとにまとめる。区分は GLOSSARY_CATEGORIES の順、
 * 区分の中は渡した順のまま。項目のない区分は返さない。
 */
export function groupGlossaryEntries(
  entries: readonly GlossaryEntry[]
): GlossaryGroup[] {
  return GLOSSARY_CATEGORIES.map((category) => ({
    category,
    entries: entries.filter((entry) => entry.category === category.id),
  })).filter((group) => group.entries.length > 0);
}
