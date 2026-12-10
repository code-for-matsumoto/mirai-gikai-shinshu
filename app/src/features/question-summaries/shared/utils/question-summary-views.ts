import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import type {
  MinutesSource,
  QuestionSummaryAnswer,
  QuestionSummaryItem,
  QuestionSummaryOrigin,
  QuestionSummaryPublishStatus,
} from "../types/question-summary-values.ts";

/*
 * 要約を、画面に出す形にする（公開ページ・管理画面）。
 */

/** どう作ったかの表示名。 */
export const QUESTION_SUMMARY_ORIGIN_LABELS: Record<
  QuestionSummaryOrigin,
  string
> = {
  human: "人が会議録を読んで書いた",
  ai_draft: "AI の下書きをもとに、人が会議録と照らし合わせて直した",
};

/** 公開の状態の表示名（管理画面）。 */
export const QUESTION_SUMMARY_STATUS_LABELS: Record<
  QuestionSummaryPublishStatus,
  string
> = {
  draft: "下書き",
  published: "公開中",
};

/** 会議録の PDF の、そのページを開くリンク（PDF のビューアーの `#page=`）。 */
export function minutesPdfHref(source: MinutesSource): string {
  return `${source.url}#page=${source.pdfPageFrom}`;
}

/** PDF のページの範囲の表示（「PDF の12〜25ページ」）。 */
export function formatPdfPages(source: MinutesSource): string {
  return source.pdfPageFrom === source.pdfPageTo
    ? `PDF の${source.pdfPageFrom}ページ`
    : `PDF の${source.pdfPageFrom}〜${source.pdfPageTo}ページ`;
}

/** 公開ページに出す要約の1項目。 */
export type PublicQuestionSummaryItem = {
  heading: string;
  /** 発言通告の項目の見出し。いま公開している通告にない見出しなら null。 */
  noticeTopic: string | null;
  question: string;
  answers: QuestionSummaryAnswer[];
};

/** 公開ページに出す要約。 */
export type PublicQuestionSummary = {
  items: PublicQuestionSummaryItem[];
  source: MinutesSource & { pdfHref: string; pagesLabel: string };
  origin: QuestionSummaryOrigin;
  originLabel: string;
  /** 公開した日（日本時間の `YYYY-MM-DD`）。 */
  publishedOn: string | null;
};

/**
 * 公開した版を、公開ページに出す形にする。発言通告の項目との結びつけは、いま公開している
 * 通告に同じ見出しの項目があるときだけ出す（通告が直されて見出しが変わったら、出さない）。
 */
export function toPublicQuestionSummary(
  published: {
    items: QuestionSummaryItem[];
    source: MinutesSource;
    origin: QuestionSummaryOrigin;
    publishedAt: string;
  },
  noticeTopics: readonly string[]
): PublicQuestionSummary {
  return {
    items: published.items.map((item) => ({
      heading: item.heading,
      noticeTopic:
        item.noticeTopic !== null && noticeTopics.includes(item.noticeTopic)
          ? item.noticeTopic
          : null,
      question: item.question,
      answers: item.answers,
    })),
    source: {
      ...published.source,
      pdfHref: minutesPdfHref(published.source),
      pagesLabel: formatPdfPages(published.source),
    },
    origin: published.origin,
    originLabel: QUESTION_SUMMARY_ORIGIN_LABELS[published.origin],
    publishedOn: isoTimestampToJapanDate(published.publishedAt),
  };
}

/** 要約の鍵（`種類:発言者の鍵`）。発言通告の発言者と、要約を突き合わせるのに使う。 */
export function questionSummaryKey(input: {
  kind: string;
  speakerKey: string;
}): string {
  return `${input.kind}:${input.speakerKey}`;
}

/** 公開している要約の、書きかけの版が公開した版と違うか（「公開していない直しがある」）。 */
export function hasUnpublishedSummaryChanges(summary: {
  publishStatus: QuestionSummaryPublishStatus;
  items: QuestionSummaryItem[];
  source: MinutesSource | null;
  origin: QuestionSummaryOrigin;
  publishedItems: QuestionSummaryItem[] | null;
  publishedSource: MinutesSource | null;
  publishedOrigin: QuestionSummaryOrigin | null;
}): boolean {
  if (summary.publishStatus !== "published") {
    return false;
  }
  return (
    JSON.stringify(summary.items) !== JSON.stringify(summary.publishedItems) ||
    JSON.stringify(summary.source) !==
      JSON.stringify(summary.publishedSource) ||
    summary.origin !== summary.publishedOrigin
  );
}
