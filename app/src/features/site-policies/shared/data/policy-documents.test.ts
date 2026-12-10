import { describe, expect, it } from "vitest";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  isExternalHref,
  richTextLinks,
  richTextToPlain,
} from "#src/lib/rich-text.ts";
import {
  collectPolicyBlocks,
  findTentativeBlocks,
} from "../utils/policy-blocks.ts";
import { CORRECTIONS } from "./corrections.ts";
import { CORRECTION_LIST_SECTION } from "./corrections-policy.ts";
import { POLICY_DOCUMENTS } from "./policy-documents.ts";
import { LEGAL_PAGES_ARE_DRAFT } from "./policy-status.ts";

/** PageToc が使う id。節の id と重ねない。 */
const RESERVED_IDS = ["page-toc-heading"];

/** サイト内のリンク先として使ってよいパス。規約・方針のページと、既存の公開ページ。 */
const KNOWN_PATHS = [
  "/",
  "/about",
  "/glossary",
  ...POLICY_DOCUMENTS.map(({ path }) => path),
];

describe("規約・方針のページの文面", () => {
  it("パスが重ならない", () => {
    const paths = POLICY_DOCUMENTS.map(({ path }) => path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it.each(
    POLICY_DOCUMENTS
  )("$path: 節の id が形式どおりで、重ならない", (document) => {
    const ids = [
      ...document.sections.map(({ id }) => id),
      ...(document.path === "/corrections" ? [CORRECTION_LIST_SECTION.id] : []),
    ];
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(RESERVED_IDS).not.toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(POLICY_DOCUMENTS)("$path: 空の節や空の文がない", (document) => {
    expect(document.title).not.toBe("");
    expect(document.description).not.toBe("");
    expect(document.lead.length).toBeGreaterThan(0);
    for (const section of document.sections) {
      const subsectionBlocks = (section.subsections ?? []).flatMap(
        ({ blocks }) => blocks
      );
      expect(section.blocks.length + subsectionBlocks.length).toBeGreaterThan(
        0
      );
      for (const subsection of section.subsections ?? []) {
        expect(subsection.blocks.length).toBeGreaterThan(0);
      }
    }
    for (const block of collectPolicyBlocks(document)) {
      const texts = block.type === "paragraph" ? [block.text] : block.items;
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(richTextToPlain(text).trim()).not.toBe("");
      }
    }
  });

  it.each(
    POLICY_DOCUMENTS
  )("$path: サイト内のリンクは、あるページを指す", (document) => {
    for (const block of collectPolicyBlocks(document)) {
      const texts = block.type === "paragraph" ? [block.text] : block.items;
      for (const link of texts.flatMap(richTextLinks)) {
        if (!isExternalHref(link.href)) {
          expect(KNOWN_PATHS).toContain(link.href);
        }
      }
    }
  });

  // 案の表示を出している間は飛ばす。false にしたら、印が残っていると失敗する。
  it.skipIf(LEGAL_PAGES_ARE_DRAFT)(
    "案の表示を外すときは、決まっていない内容の印が残っていない",
    () => {
      const remaining = POLICY_DOCUMENTS.flatMap((document) =>
        findTentativeBlocks(document).map((block) => ({
          path: document.path,
          text:
            block.type === "paragraph"
              ? richTextToPlain(block.text)
              : block.items.map(richTextToPlain).join(" / "),
        }))
      );
      expect(remaining).toEqual([]);
    }
  );
});

describe("訂正の記録", () => {
  it("日付が YYYY-MM-DD で、内容と理由が書いてある", () => {
    for (const correction of CORRECTIONS) {
      expect(isIsoDate(correction.date)).toBe(true);
      expect(correction.pageTitle.trim()).not.toBe("");
      expect(correction.summary.trim()).not.toBe("");
      expect(correction.reason.trim()).not.toBe("");
    }
  });
});
