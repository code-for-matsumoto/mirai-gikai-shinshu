import type { Href } from "void/routes";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { formatAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import {
  BILL_RESULTS,
  type BillNumberSeries,
  type BillResult,
} from "#src/features/bills/shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import { formatBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import type { SiteUpdate } from "../types/site-update.ts";
import { siteUpdateTag } from "./feed-settings.ts";

/*
 * DB から読んだ行を、更新情報（SiteUpdate）にする純粋関数。
 *
 * まとめ方:
 * - 解説: 解説（議案と詳しさ）ごとに、「公開」（いまの公開が始まったとき）と
 *   「更新」（そのあと最後に更新したとき）の2件まで。何度直しても、更新は1件の
 *   updated が新しくなるだけにする（フィードリーダーに同じ解説が並ばないように）
 * - 議案の公開: 会期と、公開した日（日本時間）ごとに1件。定例会の初日に数十件を
 *   公開しても1件で出す
 * - 議決結果: 会期と議決日ごとに1件。採決の日の数十件を1件で出し、結果ごとの件数を書く
 * - 訂正: 1件ずつ
 *
 * 項目の id は、会期（種別・年・月）・議案（番号の区分・連番）・詳しさのような、
 * 県議会が使う区切りから作る。DB の id や URL の形が変わっても、同じ更新は同じ id になる
 * （訂正の記録だけは、消さない・書き換えない記録なので DB の id を使う）。
 */

type SessionKey = { kind: AssemblySessionKind; year: number; month: number };

/** 解説の公開の履歴の1行（公開中の議案の、公開中の解説のものだけ）。 */
export type ExplanationEventRow = {
  eventId: number;
  explanationId: number;
  action: "published" | "updated";
  occurredAt: string;
  level: ExplanationLevel;
  /** いま公開している版の見出しと要約（前に公開していた版ではない）。 */
  headline: string;
  summary: string;
  bill: { title: string; numberSeries: BillNumberSeries; number: number };
  session: SessionKey;
};

/** 会期と、公開した日（日本時間の `YYYY-MM-DD`）ごとの、公開中の議案の数。 */
export type BillPublicationGroupRow = {
  session: SessionKey;
  publishedOn: string;
  count: number;
  /** その日に公開した議案のうち、最後に公開した時刻。 */
  updatedAt: string;
};

/** 会期と議決日ごとの、公開中の議案の議決結果。 */
export type BillResultGroupRow = {
  session: SessionKey;
  decidedOn: string;
  /** 議決結果が公開ページに出た時刻（公開した時刻か、公開中に結果を書いた時刻の遅い方）の最新。 */
  updatedAt: string;
  results: { result: BillResult; count: number }[];
};

export type CorrectionRow = {
  id: number;
  pageTitle: string;
  summary: string;
  createdAt: string;
};

function sessionKeyOf(session: SessionKey): string {
  return `${session.year}-${String(session.month).padStart(2, "0")}-${session.kind}`;
}

function sessionPath(session: SessionKey): string {
  return `/sessions/${formatAssemblySessionSlug(session)}`;
}

/** `2026-12-10` を「12月10日」にする。 */
function formatMonthDay(isoDate: string): string {
  return `${Number(isoDate.slice(5, 7))}月${Number(isoDate.slice(8, 10))}日`;
}

/**
 * 解説ごとに、いまの公開が始まった「公開」と、そのあと最後の「更新」だけを残す。
 * 非公開に戻してからもう一度公開したときは、前の公開のあいだの更新を出さない。
 * rows は新しい順でなくてよい。
 */
export function selectExplanationEvents(
  rows: ExplanationEventRow[]
): ExplanationEventRow[] {
  const sorted = [...rows].sort(
    (a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.eventId - a.eventId
  );
  const latestPublished = new Map<number, ExplanationEventRow>();
  const latestUpdated = new Map<number, ExplanationEventRow>();
  for (const row of sorted) {
    if (row.action === "published") {
      if (!latestPublished.has(row.explanationId)) {
        latestPublished.set(row.explanationId, row);
      }
    } else if (!latestUpdated.has(row.explanationId)) {
      latestUpdated.set(row.explanationId, row);
    }
  }
  const selected: ExplanationEventRow[] = [...latestPublished.values()];
  for (const [explanationId, updated] of latestUpdated) {
    const published = latestPublished.get(explanationId);
    // 新しい順に読んだ範囲に「公開」がなければ、更新はいまの公開のあいだのもの。
    const afterPublished =
      !published ||
      updated.occurredAt > published.occurredAt ||
      (updated.occurredAt === published.occurredAt &&
        updated.eventId > published.eventId);
    if (afterPublished) {
      selected.push(updated);
    }
  }
  return selected;
}

/** 解説の公開・更新を、更新情報にする。 */
export function buildExplanationUpdates(
  rows: ExplanationEventRow[]
): SiteUpdate[] {
  return selectExplanationEvents(rows).map((row) => {
    const billSlug = formatBillSlug({
      series: row.bill.numberSeries,
      number: row.bill.number,
    });
    const levelLabel = EXPLANATION_LEVEL_LABELS[row.level];
    const verb = row.action === "published" ? "公開" : "更新";
    return {
      id: siteUpdateTag(
        `explanation/${sessionKeyOf(row.session)}/${row.bill.numberSeries}-${row.bill.number}/${row.level}/${row.action}`
      ),
      kind:
        row.action === "published"
          ? "explanation_published"
          : "explanation_updated",
      title: `解説（${levelLabel}）を${verb}：${row.bill.title}`,
      summary: `${row.headline}\n${row.summary}`,
      path: `${sessionPath(row.session)}/bills/${billSlug}`,
      updatedAt: row.occurredAt,
    };
  });
}

/** 議案の公開を、会期と日ごとに1件の更新情報にする。 */
export function buildBillPublicationUpdates(
  rows: BillPublicationGroupRow[]
): SiteUpdate[] {
  return rows.map((row) => {
    const sessionName = formatAssemblySessionName(row.session);
    return {
      id: siteUpdateTag(
        `bills-published/${sessionKeyOf(row.session)}/${row.publishedOn}`
      ),
      kind: "bills_published",
      title: `${sessionName}の議案 ${row.count}件を公開`,
      summary: `${sessionName}の議案 ${row.count}件のページを公開しました。`,
      path: sessionPath(row.session),
      updatedAt: row.updatedAt,
    };
  });
}

/** 議決結果の件数を「原案可決 40件、同意 2件」の形にする（多い順。同じなら結果の並び順）。 */
export function formatResultBreakdown(
  results: { result: BillResult; count: number }[]
): string {
  return [...results]
    .filter((item) => item.count > 0)
    .sort(
      (a, b) =>
        b.count - a.count ||
        BILL_RESULTS.indexOf(a.result) - BILL_RESULTS.indexOf(b.result)
    )
    .map((item) => `${BILL_RESULT_LABELS[item.result]} ${item.count}件`)
    .join("、");
}

/** 議決結果を、会期と議決日ごとに1件の更新情報にする。 */
export function buildBillResultUpdates(
  rows: BillResultGroupRow[]
): SiteUpdate[] {
  return rows.map((row) => {
    const sessionName = formatAssemblySessionName(row.session);
    const total = row.results.reduce((sum, item) => sum + item.count, 0);
    const day = formatMonthDay(row.decidedOn);
    return {
      id: siteUpdateTag(
        `bill-results/${sessionKeyOf(row.session)}/${row.decidedOn}`
      ),
      kind: "bill_results",
      title: `${sessionName} ${day}の議決結果（${total}件）`,
      summary: `${day}に議決された議案 ${total}件の結果を載せました。${formatResultBreakdown(row.results)}。`,
      path: sessionPath(row.session),
      updatedAt: row.updatedAt,
    };
  });
}

/** 訂正の記録を、1件ずつの更新情報にする。 */
export function buildCorrectionUpdates(rows: CorrectionRow[]): SiteUpdate[] {
  return rows.map((row) => ({
    id: siteUpdateTag(`correction/${row.id}`),
    kind: "correction",
    title: `訂正：${row.pageTitle}`,
    summary: row.summary,
    path: "/corrections",
    updatedAt: row.createdAt,
  }));
}

/** 更新情報を新しい順に並べ、limit 件までにする。同じ時刻は id の順にそろえる。 */
export function mergeSiteUpdates(
  lists: SiteUpdate[][],
  limit: number
): SiteUpdate[] {
  return lists
    .flat()
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)
    )
    .slice(0, limit);
}

/** トップの「最近の更新」の1件。 */
export type RecentUpdate = {
  id: string;
  title: string;
  path: Href;
  /** 更新した日（日本時間の `YYYY-MM-DD`）。 */
  updatedOn: string;
};

/** 更新情報を、トップの「最近の更新」に出す形にする。 */
export function toRecentUpdates(updates: SiteUpdate[]): RecentUpdate[] {
  return updates.map((update) => ({
    id: update.id,
    title: update.title,
    path: update.path as Href,
    updatedOn:
      isoTimestampToJapanDate(update.updatedAt) ??
      update.updatedAt.slice(0, 10),
  }));
}
