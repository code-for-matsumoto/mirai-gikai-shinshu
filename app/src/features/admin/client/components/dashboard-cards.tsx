import { Link } from "@void/react";
import {
  ArrowRight,
  CircleAlert,
  FileText,
  MessagesSquare,
  MessageSquareWarning,
  RefreshCw,
} from "lucide-react";
import type { ReactNode } from "react";
import type { ImportRunView } from "#src/features/assembly-site/shared/utils/import-views.ts";
import { formatJapanDateTime } from "../../shared/utils/format-date-time.ts";

function Card({
  href,
  title,
  icon,
  attention,
  children,
}: {
  href:
    | "/admin/changes"
    | "/admin/bills?status=draft"
    | "/admin/imports"
    | "/admin/error-reports"
    | "/admin/interviews";
  title: string;
  icon: ReactNode;
  /** 対応が要るときは、枠を目立たせる。 */
  attention: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col gap-2 rounded border p-4 hover:bg-surface-muted ${
        attention ? "border-2 border-danger" : "border-line-strong"
      }`}
    >
      <span className="flex items-center gap-1.5 text-sm font-bold">
        {icon}
        {title}
      </span>
      <span className="flex-1">{children}</span>
      <span className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4">
        開く
        <ArrowRight aria-hidden="true" className="size-4" />
      </span>
    </Link>
  );
}

/** 管理画面のトップの、いま対応が要るものの数。 */
export function DashboardCards({
  pendingCandidates,
  drafts,
  openErrorReports,
  pendingInterviewResponses,
  latestRun,
  now,
}: {
  pendingCandidates: number;
  drafts: number;
  openErrorReports: number;
  pendingInterviewResponses: number;
  latestRun: ImportRunView | null;
  now: Date;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <Card
        href="/admin/changes"
        title="判断待ちの変更の候補"
        icon={<CircleAlert aria-hidden="true" className="size-4" />}
        attention={pendingCandidates > 0}
      >
        <span
          className={`text-3xl font-bold ${pendingCandidates > 0 ? "text-danger" : ""}`}
        >
          {pendingCandidates}
        </span>
        <span className="ml-1">件</span>
        <span className="block text-sm text-ink-muted">
          公開済みの議案の、県議会サイトで変わったところ
        </span>
      </Card>
      <Card
        href="/admin/bills?status=draft"
        title="下書きの議案"
        icon={<FileText aria-hidden="true" className="size-4" />}
        attention={false}
      >
        <span className="text-3xl font-bold">{drafts}</span>
        <span className="ml-1">件</span>
        <span className="block text-sm text-ink-muted">
          確かめてから公開します
        </span>
      </Card>
      <Card
        href="/admin/error-reports"
        title="未対応の誤りの報告"
        icon={<MessageSquareWarning aria-hidden="true" className="size-4" />}
        attention={openErrorReports > 0}
      >
        <span
          className={`text-3xl font-bold ${openErrorReports > 0 ? "text-danger" : ""}`}
        >
          {openErrorReports}
        </span>
        <span className="ml-1">件</span>
        <span className="block text-sm text-ink-muted">
          読んだ人から届いた、誤りの知らせ
        </span>
      </Card>
      <Card
        href="/admin/interviews"
        title="確認待ちのインタビューの回答"
        icon={<MessagesSquare aria-hidden="true" className="size-4" />}
        attention={pendingInterviewResponses > 0}
      >
        <span
          className={`text-3xl font-bold ${pendingInterviewResponses > 0 ? "text-danger" : ""}`}
        >
          {pendingInterviewResponses}
        </span>
        <span className="ml-1">件</span>
        <span className="block text-sm text-ink-muted">
          レポートに含めるかを、まだ決めていない回答
        </span>
      </Card>
      <Card
        href="/admin/imports"
        title="最後の取り込み"
        icon={<RefreshCw aria-hidden="true" className="size-4" />}
        attention={latestRun?.status === "failed" || !!latestRun?.stalled}
      >
        {latestRun ? (
          <>
            <span
              className={`text-xl font-bold ${latestRun.status === "failed" ? "text-danger" : latestRun.stalled ? "text-caution" : ""}`}
            >
              {latestRun.statusLabel}
            </span>
            <span className="block text-sm text-ink-muted">
              {formatJapanDateTime(latestRun.startedAt, now)} 開始・
              {latestRun.triggerLabel}
            </span>
          </>
        ) : (
          <span className="text-sm">まだ取り込んでいません</span>
        )}
      </Card>
    </div>
  );
}
