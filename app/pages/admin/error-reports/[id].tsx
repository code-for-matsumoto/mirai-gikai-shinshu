import { Link } from "@void/react";
import { ArrowLeft, Check, RotateCcw, Save } from "lucide-react";
import type { ReactNode } from "react";
import type { Href } from "void/routes";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { ErrorReportStatusBadge } from "#src/features/error-reports/client/components/error-report-status-badge.tsx";
import {
  MAX_REPORT_NOTE_LENGTH,
  RESOLVED_REPORT_RETENTION_DAYS,
} from "#src/features/error-reports/shared/utils/error-report-settings.ts";
import type { Props } from "./[id].server.ts";

const linkClass = "text-primary underline underline-offset-4";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

export default function AdminErrorReportPage({
  shell,
  report,
  bill,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title={`誤りの報告 #${report.id}`}
      description={
        <p>
          確かめ方と、訂正の履歴に載せるかの決め方は
          docs/shinshu/corrections-procedure.md
          に従います。送った人には返事をしません（連絡先を受け取っていません）。
        </p>
      }
    >
      <p>
        <Link
          href="/admin/error-reports"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          誤りの報告の一覧に戻る
        </Link>
      </p>

      <dl className="divide-y divide-line border-y border-line">
        <Fact label="状態">
          <ErrorReportStatusBadge status={report.status} />
          {report.resolvedAt && (
            <span className="ml-2 text-sm text-ink-muted">
              {formatJapanDateTime(report.resolvedAt, nowDate)}に
              {report.resolvedByName ?? "管理者"}が対応済みに
            </span>
          )}
        </Fact>
        <Fact label="受け付けた日時">
          <time dateTime={report.createdAt}>
            {formatJapanDateTime(report.createdAt, nowDate)}
          </time>
        </Fact>
        <Fact label="報告されたページ">
          {report.pageLinkable ? (
            <Link
              href={report.pagePath as Href}
              className={`${linkClass} break-all`}
            >
              {report.pagePath}
            </Link>
          ) : (
            <span className="break-all">{report.pagePath}</span>
          )}
        </Fact>
        <Fact label="議案">
          {bill ? (
            <>
              <Link
                href={`/admin/bills/${bill.id}` as Href}
                className={linkClass}
              >
                {bill.label}
              </Link>
              {!bill.published && (
                <span className="ml-2 text-sm text-ink-muted">
                  （いまは下書き）
                </span>
              )}
            </>
          ) : (
            <span className="text-ink-muted">見つかりません</span>
          )}
        </Fact>
      </dl>

      <section aria-labelledby="report-body-heading" className="space-y-2">
        <h2 id="report-body-heading" className="text-lg font-bold">
          報告の本文
        </h2>
        <p className="text-sm text-ink-muted">
          送られた文章をそのまま出しています。URL
          らしい文字もリンクにしていません。開くときは、確かめてからアドレス欄に写してください。
        </p>
        {/* 文字のまま出す（HTML として読ませない・リンクにしない）。 */}
        <p className="whitespace-pre-wrap break-words rounded border border-line bg-surface-muted p-4">
          {report.body}
        </p>
      </section>

      <section aria-labelledby="report-status-heading" className="space-y-3">
        <h2 id="report-status-heading" className="text-lg font-bold">
          対応
        </h2>
        {report.status === "open" ? (
          <ActionForm
            action="/admin/error-reports/[id]?resolve"
            params={{ id: String(report.id) }}
            label="対応済みにする"
            className="space-y-2"
          >
            <p className="text-sm text-ink-muted">
              確かめ終わったら（直した・誤りではなかった・いまは確かめられない）、対応済みにします。対応済みの報告は
              {RESOLVED_REPORT_RETENTION_DAYS}日たつと消えます。
            </p>
            <SubmitButton variant="primary">
              <Check aria-hidden="true" className="size-4" />
              対応済みにする
            </SubmitButton>
          </ActionForm>
        ) : (
          <ActionForm
            action="/admin/error-reports/[id]?reopen"
            params={{ id: String(report.id) }}
            label="未対応に戻す"
            className="space-y-2"
          >
            <SubmitButton>
              <RotateCcw aria-hidden="true" className="size-4" />
              未対応に戻す
            </SubmitButton>
          </ActionForm>
        )}
      </section>

      <section aria-labelledby="report-note-heading" className="space-y-3">
        <h2 id="report-note-heading" className="text-lg font-bold">
          メモ
        </h2>
        <ActionForm
          action="/admin/error-reports/[id]?saveNote"
          params={{ id: String(report.id) }}
          label="メモ"
          fields={["note"]}
          className="space-y-3"
        >
          <TextField
            id="report-note"
            name="note"
            label="管理者のメモ（公開しません）"
            defaultValue={report.adminNote}
            maxLength={MAX_REPORT_NOTE_LENGTH}
            multiline
            hint="確かめた結果や、直した議案・訂正の記録などを書きます。報告した人を特定できることは書きません。"
          />
          <SubmitButton>
            <Save aria-hidden="true" className="size-4" />
            メモを保存する
          </SubmitButton>
        </ActionForm>
      </section>
    </AdminShell>
  );
}
