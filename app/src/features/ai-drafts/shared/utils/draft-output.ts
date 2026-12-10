import { z } from "zod";
import {
  EXPLANATION_LEVELS,
  type ExplanationLevel,
} from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import {
  MAX_HEADLINE_LENGTH,
  MAX_SUMMARY_LENGTH,
} from "#src/features/bill-explanations/shared/utils/explanation-forms.ts";
import { MAX_EXPLANATION_BODY_LENGTH } from "#src/features/bill-explanations/shared/utils/explanation-markdown.ts";
import type { AiDraftClaim } from "../types/ai-draft-values.ts";

/*
 * モデルに返させる形（構造化出力）と、返ってきたものの検査。
 *
 * モデルに渡す形には、長さなどの制約を書かない（プロバイダによって、使えない
 * JSON Schema の指定があるため）。長さ・出典の番号・抜き出しは、ここで確かめる。
 */

const claimSchema = z.object({
  statement: z.string().describe("解説の中の、事実の記述（60字ほどまで）"),
  sourceNumbers: z
    .array(z.number().int())
    .describe("もとにした出典の番号。議案の情報は 0"),
  excerpt: z
    .string()
    .describe("もとにした出典の箇所を、出典の文字のとおりに抜き出したもの"),
});

const levelSchema = z.object({
  headline: z.string().describe("見出し"),
  summary: z.string().describe("要約"),
  body: z.string().describe("本文（Markdown）"),
  claims: z.array(claimSchema).describe("出典との対応"),
  gaps: z
    .array(z.string())
    .describe("出典にない・確かめられなかったこと。なければ空"),
});

/** モデルに返させる形。「ふつう」と「くわしく」の2つ。 */
export const draftOutputSchema = z.object({
  standard: levelSchema.describe("ふつう"),
  detailed: levelSchema.describe("くわしく"),
});

export type DraftOutput = z.infer<typeof draftOutputSchema>;

/** 検査を通った、詳しさ1つ分の下書き。 */
export type CheckedLevelDraft = {
  headline: string;
  summary: string;
  body: string;
  claims: AiDraftClaim[];
  gaps: string[];
};

export type DraftCheckResult =
  | { ok: true; drafts: Record<ExplanationLevel, CheckedLevelDraft> }
  | {
      ok: false;
      /** 問題の一覧。決まった文だけで、モデルが返した本文は入れない。 */
      problems: string[];
    };

/**
 * 抜き出しを出典の中で探すための形にそろえる。全角・半角（NFKC）と空白・改行の
 * 違いは無視する（モデルが全角の数字を半角にしたり、改行を詰めたりするため）。
 */
export function normalizeForSearch(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, "");
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

/**
 * 出典との対応の1行を、確かめた形にする。
 * - 出典の番号は、渡した範囲（0〜出典の数）のものだけを残す（重ねない・小さい順）
 * - 抜き出しが、番号の出典の本文の中に実際にあるかを確かめる
 * normalizedSources は、出典0から順の本文を normalizeForSearch にかけたもの。
 * 評価（ai-evals）も、同じ確かめ方で数えるためにこれを使う。
 */
export function checkClaim(
  claim: z.infer<typeof claimSchema>,
  normalizedSources: string[]
): AiDraftClaim {
  const sourceNumbers = [...new Set(claim.sourceNumbers)]
    .filter((number) => number >= 0 && number < normalizedSources.length)
    .sort((a, b) => a - b);
  const excerpt = claim.excerpt.trim();
  const needle = normalizeForSearch(excerpt);
  const excerptFound =
    needle.length > 0 &&
    sourceNumbers.some((number) => normalizedSources[number].includes(needle));
  return {
    statement: claim.statement.trim(),
    sourceNumbers,
    excerpt,
    excerptFound,
  };
}

/**
 * モデルが返したものを確かめる。sourceTexts は、出典0（議案の情報）から順の本文。
 * 形が違う・空の欄がある・長すぎるときは、失敗にする（下書きとして取り込めないため）。
 * 抜き出しが見つからない・番号が範囲の外、は失敗にせず、対応の行に印を付けて残す
 * （管理者が確かめるときに目立たせる）。
 */
export function checkDraftOutput(
  output: unknown,
  sourceTexts: string[]
): DraftCheckResult {
  const parsed = draftOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, problems: ["出力が決まった形になっていなかった"] };
  }
  const normalizedSources = sourceTexts.map(normalizeForSearch);
  const problems: string[] = [];
  const drafts = {} as Record<ExplanationLevel, CheckedLevelDraft>;
  for (const level of EXPLANATION_LEVELS) {
    const label = `「${EXPLANATION_LEVEL_LABELS[level]}」`;
    const raw = parsed.data[level];
    const draft: CheckedLevelDraft = {
      headline: raw.headline.trim(),
      summary: normalizeNewlines(raw.summary),
      body: normalizeNewlines(raw.body),
      claims: raw.claims.map((claim) => checkClaim(claim, normalizedSources)),
      gaps: raw.gaps.map((gap) => gap.trim()).filter((gap) => gap !== ""),
    };
    const limits: [keyof CheckedLevelDraft, string, number][] = [
      ["headline", "見出し", MAX_HEADLINE_LENGTH],
      ["summary", "要約", MAX_SUMMARY_LENGTH],
      ["body", "本文", MAX_EXPLANATION_BODY_LENGTH],
    ];
    for (const [field, name, max] of limits) {
      const value = draft[field] as string;
      if (value === "") {
        problems.push(`${label}の${name}が空だった`);
      } else if (value.length > max) {
        problems.push(`${label}の${name}が${max}文字を超えていた`);
      }
    }
    drafts[level] = draft;
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, drafts };
}

/** 管理画面に出す、出典との対応の確かめにくい行の数。 */
export function countClaimWarnings(claims: AiDraftClaim[]): {
  /** 抜き出しが出典の中に見つからなかった行。 */
  excerptNotFound: number;
  /** 出典の番号が1つもそろわなかった行。 */
  withoutSource: number;
} {
  return {
    excerptNotFound: claims.filter((claim) => !claim.excerptFound).length,
    withoutSource: claims.filter((claim) => claim.sourceNumbers.length === 0)
      .length,
  };
}
