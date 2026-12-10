import type { PolicyDocument } from "../types/policy-document.ts";
import { CORRECTIONS_POLICY } from "./corrections-policy.ts";
import { DISCLAIMER } from "./disclaimer.ts";
import { EDITORIAL_POLICY } from "./editorial-policy.ts";
import { PRIVACY_POLICY } from "./privacy-policy.ts";
import { TERMS } from "./terms.ts";

/**
 * 規約・方針のページ。フッターと「このサイトについて」のリンクは、この順に並べる。
 * 解説の作り方（編集方針・訂正の履歴）を先に、規約を後に置く。
 */
export const POLICY_DOCUMENTS: readonly PolicyDocument[] = [
  EDITORIAL_POLICY,
  CORRECTIONS_POLICY,
  TERMS,
  PRIVACY_POLICY,
  DISCLAIMER,
];
