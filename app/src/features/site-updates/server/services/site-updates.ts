import type { Database } from "#src/lib/database.ts";
import type { SiteUpdate } from "../../shared/types/site-update.ts";
import {
  buildBillPublicationUpdates,
  buildBillResultUpdates,
  buildCorrectionUpdates,
  buildExplanationUpdates,
  mergeSiteUpdates,
  type RecentUpdate,
  toRecentUpdates,
} from "../../shared/utils/site-update-entries.ts";
import {
  findRecentBillPublicationGroups,
  findRecentBillResultGroups,
  findRecentCorrections,
  findRecentExplanationEvents,
} from "../repositories/site-update-repository.ts";

/**
 * 解説の公開の履歴は、1つの解説に何行もある（更新のたびに1行）。まとめると
 * 件数が減るので、載せる件数より多めに読む。
 */
const EXPLANATION_EVENTS_PER_UPDATE = 5;

/**
 * 更新情報を、新しい順に limit 件まで返す（フィード `/feed.xml` とトップの「最近の更新」）。
 * 公開している議案・解説と、訂正の記録だけから作る。
 */
export async function loadSiteUpdates(
  db: Database,
  limit: number
): Promise<SiteUpdate[]> {
  const [explanationEvents, publicationGroups, resultGroups, correctionRows] =
    await Promise.all([
      findRecentExplanationEvents(db, limit * EXPLANATION_EVENTS_PER_UPDATE),
      findRecentBillPublicationGroups(db, limit),
      findRecentBillResultGroups(db, limit),
      findRecentCorrections(db, limit),
    ]);
  return mergeSiteUpdates(
    [
      buildExplanationUpdates(explanationEvents),
      buildBillPublicationUpdates(publicationGroups),
      buildBillResultUpdates(resultGroups),
      buildCorrectionUpdates(correctionRows),
    ],
    limit
  );
}

/**
 * トップの「最近の更新」。フィードと同じ読み出しから、画面に要る値だけを返す
 * （要約は出さない。日付は日本時間の `YYYY-MM-DD`）。
 */
export async function loadRecentUpdates(
  db: Database,
  limit: number
): Promise<RecentUpdate[]> {
  return toRecentUpdates(await loadSiteUpdates(db, limit));
}
