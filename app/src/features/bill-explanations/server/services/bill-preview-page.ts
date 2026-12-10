import { findBillDetailForAdmin } from "#src/features/bills/server/repositories/bill-repository.ts";
import {
  type BillPageData,
  buildBillPageData,
} from "#src/features/bills/server/services/public-bill-pages.ts";
import { findCorrectionsByBillId } from "#src/features/corrections/server/repositories/correction-repository.ts";
import { findThemesForBill } from "#src/features/themes/server/repositories/theme-repository.ts";
import { toThemeLink } from "#src/features/themes/shared/types/theme-summary.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  ExplanationLevel,
  ExplanationPublishStatus,
} from "../../shared/types/bill-explanation-values.ts";
import { hasUnpublishedChanges } from "../../shared/utils/explanation-changes.ts";
import { buildExplanationPanels } from "../../shared/utils/explanation-panels.ts";
import { isPreviewTokenShape } from "../preview-token.ts";
import {
  type BillExplanation,
  findBillIdByPreviewToken,
  findExplanationsForAdmin,
} from "../repositories/bill-explanation-repository.ts";

/** 解説の、書きかけの版の状態（プレビューの帯に出す）。 */
export type PreviewExplanationState = {
  publishStatus: ExplanationPublishStatus;
  /** 公開した版と、書きかけの版が違うか（公開していなければ false）。 */
  hasUnpublishedChanges: boolean;
};

export type BillPreviewPageData = BillPageData & {
  preview: {
    billPublished: boolean;
    explanations: Record<ExplanationLevel, PreviewExplanationState | null>;
  };
};

function stateOf(
  rows: readonly BillExplanation[],
  level: ExplanationLevel
): PreviewExplanationState | null {
  const row = rows.find((item) => item.level === level);
  return row
    ? {
        publishStatus: row.publishStatus,
        hasUnpublishedChanges: hasUnpublishedChanges(row),
      }
    : null;
}

/**
 * プレビューのページ。トークンの議案を、下書きでも読み、解説は書きかけの版を出す
 * （公開した日は出さない）。ないトークンなら null（404 にする）。
 */
export async function loadBillPreviewPage(
  db: Database,
  token: string,
  today: string
): Promise<BillPreviewPageData | null> {
  if (!isPreviewTokenShape(token)) {
    return null;
  }
  const billId = await findBillIdByPreviewToken(db, token);
  if (billId === null) {
    return null;
  }
  const detail = await findBillDetailForAdmin(db, billId);
  if (!detail) {
    return null;
  }
  const [rows, corrections, themes] = await Promise.all([
    findExplanationsForAdmin(db, billId),
    findCorrectionsByBillId(db, billId),
    findThemesForBill(db, billId),
  ]);
  const page = buildBillPageData(detail, today, {
    explanations: buildExplanationPanels(
      rows.map((row) => ({
        level: row.level,
        headline: row.headline,
        summary: row.summary,
        body: row.body,
        origin: row.origin,
        sources: row.sources,
        firstPublishedAt: null,
        publishedAt: null,
      }))
    ),
    corrections,
    themes: themes.map(toThemeLink),
  });
  return {
    ...page,
    preview: {
      billPublished: detail.bill.publishStatus === "published",
      explanations: {
        standard: stateOf(rows, "standard"),
        detailed: stateOf(rows, "detailed"),
      },
    },
  };
}
