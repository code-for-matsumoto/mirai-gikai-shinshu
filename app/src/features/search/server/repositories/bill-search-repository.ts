import { assemblySessions, billExplanations, bills } from "@schema";
import { and, desc, eq, or, type SQL, sql } from "void/db";
import type { BillWithSession } from "#src/features/bills/server/repositories/bill-repository.ts";
import { BILL_NUMBER_SERIES } from "#src/features/bills/shared/types/bill-values.ts";
import type { Database } from "#src/lib/database.ts";

/*
 * 議案の検索（公開ページの /search）。D1 の SQL で探す。
 *
 * 対象は、公開している議案の件名と、公開している解説の公開した版（published_ の列）の
 * 見出し・要約・本文。下書きの議案と、書きかけの版（headline・summary・body）は探さない。
 *
 * FTS5 ではなく、文字の位置（instr）で探す。
 * - FTS5 の trigram は3文字より短い語（「予算」「医療」）を引けず、unicode61 は日本語を語に分けない
 * - 議案は多くても数千件で、すべての行を読んでも足りる
 * - instr は % や _ を特別な文字として扱わないので、利用者の入力をそのまま渡せる（LIKE のエスケープが要らない）
 * 英字の大文字・小文字は区別しない（lower は ASCII だけを小文字にする）。
 */

const isPublished = eq(bills.publishStatus, "published");

/** 番号の区分を、県議会のページと同じ順に並べる式。 */
const seriesOrder = sql`case ${bills.numberSeries} ${sql.join(
  BILL_NUMBER_SERIES.map((series, index) => sql`when ${series} then ${index}`),
  sql` `
)} end`;

function contains(column: SQL | typeof bills.title, text: string): SQL {
  return sql`instr(lower(${column}), lower(${text})) > 0`;
}

/** 1つの候補の表記が、件名か、公開している解説の公開した版のどこかに入っている。 */
function matchesVariant(variant: string): SQL {
  const explanation = billExplanations;
  return sql`(${contains(bills.title, variant)} or exists (select 1 from ${explanation} where ${explanation.billId} = ${bills.id} and ${explanation.publishStatus} = 'published' and (${contains(sql`${explanation.publishedHeadline}`, variant)} or ${contains(sql`${explanation.publishedSummary}`, variant)} or ${contains(sql`${explanation.publishedBody}`, variant)})))`;
}

/**
 * 公開している議案を探す。terms は語ごとの表記の候補（search-query.ts）。
 * すべての語が当たるものを、会期の新しい順（会期の中は番号の順）に、limit 件まで返す。
 */
export async function searchPublishedBills(
  db: Database,
  terms: string[][],
  limit: number
): Promise<BillWithSession[]> {
  if (terms.length === 0) {
    return [];
  }
  const conditions = terms.map(
    (variants) => or(...variants.map(matchesVariant)) as SQL
  );
  return db
    .select({ bill: bills, session: assemblySessions })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(and(isPublished, ...conditions))
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      desc(assemblySessions.id),
      seriesOrder,
      bills.number
    )
    .limit(limit);
}
