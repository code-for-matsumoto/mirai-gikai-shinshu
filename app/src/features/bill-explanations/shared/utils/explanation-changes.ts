import type {
  ExplanationOrigin,
  ExplanationPublishStatus,
  ExplanationSource,
} from "../types/bill-explanation-values.ts";

/** 書きかけの版と公開した版（解説の行のうち、比べるのに使う列）。 */
export type ExplanationVersions = {
  publishStatus: ExplanationPublishStatus;
  headline: string;
  summary: string;
  body: string;
  origin: ExplanationOrigin;
  sources: ExplanationSource[];
  publishedHeadline: string | null;
  publishedSummary: string | null;
  publishedBody: string | null;
  publishedOrigin: ExplanationOrigin | null;
  publishedSources: ExplanationSource[] | null;
};

/**
 * 公開している解説に、まだ公開していない直し（書きかけの版と公開した版の違い）があるか。
 * 公開していなければ false。
 */
export function hasUnpublishedChanges(row: ExplanationVersions): boolean {
  return (
    row.publishStatus === "published" &&
    (row.headline !== row.publishedHeadline ||
      row.summary !== row.publishedSummary ||
      row.body !== row.publishedBody ||
      row.origin !== row.publishedOrigin ||
      JSON.stringify(row.sources) !== JSON.stringify(row.publishedSources))
  );
}
