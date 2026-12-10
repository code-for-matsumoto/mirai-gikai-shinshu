import type { BillKind } from "../types/bill-values.ts";

/** 議案の種類ごとの、用語集で引く語。用語集にない種類は null。 */
const KIND_TERMS: Record<BillKind, string | null> = {
  budget: null,
  ordinance: "条例",
  case: "事件議案",
  personnel: "人事案",
  accounts: "決算",
  opinion: "意見書",
  resolution: "決議",
  rule: null,
  report: "専決処分",
  other: null,
  unknown: null,
};

/**
 * 議案の種類を説明する、用語集の語。
 * 予算は、件名から補正予算か当初予算かを見分ける。報告は、専決処分の報告だけを引く。
 */
export function glossaryTermForBillKind(
  kind: BillKind,
  title: string
): string | null {
  if (kind === "budget") {
    return title.includes("補正予算") ? "補正予算" : "当初予算";
  }
  // 報告には、専決処分の報告のほか、予算の繰越しの報告などもある。
  if (kind === "report") {
    return title.includes("専決処分") ? "専決処分" : null;
  }
  return KIND_TERMS[kind];
}
