import { Link } from "@void/react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type {
  BillListItem,
  BillSeriesGroup,
} from "../../server/services/public-bill-pages.ts";
import {
  BILL_KIND_LABELS,
  BILL_NUMBER_SERIES_LABELS,
} from "../../shared/utils/bill-labels.ts";
import { billHref } from "../../shared/utils/public-paths.ts";
import { BillStatusBadge } from "./bill-status-badge.tsx";

/**
 * 議案の一覧の1行。番号・種類・件名・いまの状況。
 * 本家の小さい議案のカード（compact）に寄せて、1件ずつ枠の付いた白いカードにする。
 * カードのどこを押しても議案のページに移る（件名のリンクを link-stretched で広げる）。
 */
export function BillListRow({
  sessionSlug,
  bill,
  sessionName,
}: {
  sessionSlug: string;
  bill: BillListItem;
  /** 会期をまたぐ一覧（トップの「最近議決された議案」）では、会期の名前も出す。 */
  sessionName?: string;
}) {
  return (
    <li className="relative rounded-xl border border-ink bg-surface p-4 hover:bg-canvas sm:flex sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
          {sessionName && <span>{sessionName}</span>}
          <span className="font-bold text-ink">{bill.numberLabel}</span>
          <span aria-hidden="true">・</span>
          <span>{BILL_KIND_LABELS[bill.kind]}</span>
        </p>
        <Link
          href={billHref(sessionSlug, bill.slug)}
          className="link-stretched block font-bold leading-snug text-ink underline-offset-4 hover:underline"
        >
          {/* 同じ件名の議案（指定管理者の指定など）が並ぶので、読み上げでは番号も読む。 */}
          <span className="sr-only">{bill.numberLabel} </span>
          {bill.title}
        </Link>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:mt-0 sm:shrink-0 sm:flex-col sm:items-end">
        <BillStatusBadge status={bill.status} result={bill.result} />
        {bill.decidedOn && (
          <span className="whitespace-nowrap text-sm text-ink-muted">
            {formatJapaneseDate(bill.decidedOn)}
          </span>
        )}
      </div>
    </li>
  );
}

/** 番号の区分（知事提出議案など）ごとに見出しを付けた議案の一覧。 */
export function BillList({
  sessionSlug,
  groups,
}: {
  sessionSlug: string;
  groups: BillSeriesGroup[];
}) {
  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section
          key={group.series}
          aria-labelledby={`bills-${group.series}`}
          className="space-y-3"
        >
          <h3
            id={`bills-${group.series}`}
            className="flex items-baseline gap-2 text-lg font-bold"
          >
            {BILL_NUMBER_SERIES_LABELS[group.series]}
            <span className="text-sm font-normal text-ink-muted">
              {group.bills.length}件
            </span>
          </h3>
          <ul className="space-y-3">
            {group.bills.map((bill) => (
              <BillListRow
                key={bill.slug}
                sessionSlug={sessionSlug}
                bill={bill}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
