import type { PolicyBlock, PolicyDocument } from "../types/policy-document.ts";

/** ページの文面のかたまりを、要約・節・小さな節の順にすべて返す。 */
export function collectPolicyBlocks(document: PolicyDocument): PolicyBlock[] {
  return [
    ...document.lead,
    ...document.sections.flatMap((section) => [
      ...section.blocks,
      ...(section.subsections ?? []).flatMap(({ blocks }) => blocks),
    ]),
  ];
}

/** 決まっていない内容の印（tentative）が付いたかたまりを返す。 */
export function findTentativeBlocks(document: PolicyDocument): PolicyBlock[] {
  return collectPolicyBlocks(document).filter((block) => block.tentative);
}
