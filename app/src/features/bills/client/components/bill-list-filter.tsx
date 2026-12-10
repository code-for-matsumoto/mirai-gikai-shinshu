import { Link } from "@void/react";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import type { BillStatus } from "../../shared/types/bill-status-values.ts";
import type { BillKind } from "../../shared/types/bill-values.ts";
import { BILL_KIND_LABELS } from "../../shared/utils/bill-labels.ts";
import {
  type BillListFacets,
  type BillListFilter,
  type FacetOption,
  hasActiveFilter,
} from "../../shared/utils/bill-list-filter.ts";
import { BILL_STATUS_LABELS } from "../../shared/utils/bill-status.ts";
import { sessionFilterHref } from "../../shared/utils/public-paths.ts";

/*
 * 議案の一覧の絞り込み。選択肢はリンク（`?kind=…&result=…`）にしてあり、
 * JavaScript が動かなくても使える。選んでいるものは、色に加えて
 * チェックの印と aria-current で示す。
 */

const chipBase =
  "inline-flex min-h-11 items-center gap-1 rounded-full border px-3 py-1 text-sm underline-offset-4";
const chipIdle = `${chipBase} border-line-strong bg-surface text-ink hover:border-primary hover:text-primary`;
const chipSelected = `${chipBase} border-primary bg-primary font-bold text-primary-ink`;

function Chip({
  href,
  selected,
  children,
}: {
  href: ReturnType<typeof sessionFilterHref>;
  selected: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={selected ? "true" : undefined}
        className={selected ? chipSelected : chipIdle}
      >
        {selected && <Check aria-hidden="true" className="size-4" />}
        {children}
      </Link>
    </li>
  );
}

function FacetGroup<T extends string>({
  id,
  label,
  options,
  labelOf,
  allSelected,
  allHref,
  hrefOf,
}: {
  id: string;
  label: string;
  options: FacetOption<T>[];
  labelOf: (value: T) => string;
  allSelected: boolean;
  allHref: ReturnType<typeof sessionFilterHref>;
  hrefOf: (value: T) => ReturnType<typeof sessionFilterHref>;
}) {
  const headingId = `bill-filter-${id}`;
  return (
    <div className="space-y-2">
      <h3 id={headingId} className="text-sm font-bold text-ink-muted">
        {label}で絞る
      </h3>
      <ul aria-labelledby={headingId} className="flex flex-wrap gap-2">
        <Chip href={allHref} selected={allSelected}>
          すべて
        </Chip>
        {options.map((option) => (
          <Chip
            key={option.value}
            href={hrefOf(option.value)}
            selected={option.selected}
          >
            {labelOf(option.value)}
            <span className={option.selected ? "" : "text-ink-muted"}>
              {option.count}件
            </span>
          </Chip>
        ))}
      </ul>
    </div>
  );
}

export function BillListFilterNav({
  sessionSlug,
  filter,
  facets,
  totalCount,
  shownCount,
}: {
  sessionSlug: string;
  filter: BillListFilter;
  facets: BillListFacets;
  totalCount: number;
  shownCount: number;
}) {
  const hrefWith = (next: Partial<BillListFilter>) =>
    sessionFilterHref(sessionSlug, { ...filter, ...next });
  return (
    <div className="space-y-4 rounded-lg border border-line bg-surface-muted p-4">
      <FacetGroup<BillKind>
        id="kind"
        label="種類"
        options={facets.kinds}
        labelOf={(kind) => BILL_KIND_LABELS[kind]}
        allSelected={filter.kind === null}
        allHref={hrefWith({ kind: null })}
        hrefOf={(kind) => hrefWith({ kind })}
      />
      <FacetGroup<BillStatus>
        id="result"
        label="結果"
        options={facets.results}
        labelOf={(status) => BILL_STATUS_LABELS[status]}
        allSelected={filter.result === null}
        allHref={hrefWith({ result: null })}
        hrefOf={(result) => hrefWith({ result })}
      />
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
        <span>
          {totalCount}件のうち <strong>{shownCount}件</strong>を表示しています
        </span>
        {hasActiveFilter(filter) && (
          <Link
            href={sessionFilterHref(sessionSlug, { kind: null, result: null })}
            className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
          >
            <X aria-hidden="true" className="size-4" />
            絞り込みをやめる
          </Link>
        )}
      </p>
    </div>
  );
}
