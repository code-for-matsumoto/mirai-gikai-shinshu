import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import type {
  ExplanationLevel,
  ExplanationOrigin,
  ExplanationSource,
} from "../types/bill-explanation-values.ts";
import {
  type MarkdownBlock,
  parseExplanationMarkdown,
} from "./explanation-markdown.ts";

/** 画面に出す解説（1つの詳しさ）。本文は、読んだあとの木で渡す。 */
export type ExplanationView = {
  level: ExplanationLevel;
  headline: string;
  summary: string;
  blocks: MarkdownBlock[];
  sources: ExplanationSource[];
  origin: ExplanationOrigin;
  /** 初めて公開した日（日本時間の `YYYY-MM-DD`）。公開していなければ null。 */
  publishedOn: string | null;
  /** 公開した版を最後に写した日。初めて公開した日と同じなら null。 */
  updatedOn: string | null;
};

/** 議案のページの解説。詳しさごとに、なければ null。 */
export type ExplanationPanels = Record<
  ExplanationLevel,
  ExplanationView | null
>;

/** 解説の1つの版と、公開の日時（プレビューでは公開していないことがある）。 */
export type ExplanationSourceVersion = {
  level: ExplanationLevel;
  headline: string;
  summary: string;
  body: string;
  origin: ExplanationOrigin;
  sources: ExplanationSource[];
  firstPublishedAt: string | null;
  publishedAt: string | null;
};

function toView(version: ExplanationSourceVersion): ExplanationView {
  const publishedOn = version.firstPublishedAt
    ? isoTimestampToJapanDate(version.firstPublishedAt)
    : null;
  const lastPublishedOn = version.publishedAt
    ? isoTimestampToJapanDate(version.publishedAt)
    : null;
  return {
    level: version.level,
    headline: version.headline,
    summary: version.summary,
    blocks: parseExplanationMarkdown(version.body),
    sources: version.sources,
    origin: version.origin,
    publishedOn,
    updatedOn: lastPublishedOn !== publishedOn ? lastPublishedOn : null,
  };
}

/**
 * 解説の版を、詳しさごとの表示にまとめる。解説が1つもなければ null
 * （議案のページは、基本情報だけで成り立つ）。
 */
export function buildExplanationPanels(
  versions: readonly ExplanationSourceVersion[]
): ExplanationPanels | null {
  if (versions.length === 0) {
    return null;
  }
  const find = (level: ExplanationLevel) => {
    const version = versions.find((item) => item.level === level);
    return version ? toView(version) : null;
  };
  return { standard: find("standard"), detailed: find("detailed") };
}
