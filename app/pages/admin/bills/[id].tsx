import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { BillExplanationsAdminPanel } from "#src/features/bill-explanations/client/components/bill-explanations-admin-panel.tsx";
import { BillCandidatePanel } from "#src/features/assembly-site/client/components/bill-candidate-panel.tsx";
import { BillEditForm } from "#src/features/bills/client/components/bill-edit-form.tsx";
import { BillPublishControls } from "#src/features/bills/client/components/bill-publish-controls.tsx";
import { DeliberationStepsForm } from "#src/features/bills/client/components/deliberation-steps-form.tsx";
import { BILL_SUBMITTER_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import { CorrectionAdminPanel } from "#src/features/corrections/client/components/correction-admin-panel.tsx";
import { BillThemesPanel } from "#src/features/themes/client/components/bill-themes-panel.tsx";
import type { Props } from "./[id].server.ts";

export default function AdminBillPage({
  shell,
  bill,
  session,
  steps,
  candidate,
  publicPath,
  explanations,
  previewUrl,
  events,
  corrections,
  themes,
  selectedThemeIds,
  today,
  now,
}: Props) {
  const billLabel = `${bill.numberLabel} ${bill.title}`;
  return (
    <AdminShell
      shell={shell}
      title={billLabel}
      description={
        <p>
          {session.name}・{BILL_SUBMITTER_LABELS[bill.submitter]}提出・最終更新{" "}
          {formatJapanDateTime(bill.updatedAt, new Date(now))}
        </p>
      }
    >
      <p>
        <Link
          href={`/admin/bills?session=${session.id}`}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}の議案の一覧に戻る
        </Link>
      </p>

      <BillPublishControls
        billId={bill.id}
        billLabel={billLabel}
        status={bill.publishStatus}
      />

      {publicPath && (
        <p className="text-sm">
          <a
            href={publicPath}
            className="text-primary underline underline-offset-4"
          >
            公開ページを見る
          </a>
        </p>
      )}

      {candidate && (
        <BillCandidatePanel billId={bill.id} candidate={candidate} />
      )}

      <BillExplanationsAdminPanel
        billId={bill.id}
        explanations={explanations}
        previewUrl={previewUrl}
        events={events}
        now={now}
      />

      <BillThemesPanel
        billId={bill.id}
        billLabel={billLabel}
        themes={themes}
        selectedThemeIds={selectedThemeIds}
        featuredAt={
          bill.featuredAt
            ? formatJapanDateTime(bill.featuredAt, new Date(now))
            : null
        }
        published={bill.publishStatus === "published"}
      />

      <section aria-labelledby="bill-edit-heading" className="space-y-3">
        <h2 id="bill-edit-heading" className="text-lg font-bold">
          項目
        </h2>
        <p className="text-sm">
          <ExternalLink href={bill.sourceUrl}>
            県議会のページで確かめる
          </ExternalLink>
        </p>
        <BillEditForm bill={bill} />
      </section>

      <section aria-labelledby="bill-steps-heading" className="space-y-3">
        <h2 id="bill-steps-heading" className="text-lg font-bold">
          審議の経過
        </h2>
        <p className="text-sm text-ink-muted">
          上程・委員会付託・委員会採決・本会議採決を、起きた順に入れます。委員会の名前は付託と委員会採決のとき、結果は採決のときだけ入れます。
        </p>
        <DeliberationStepsForm billId={bill.id} steps={steps} />
      </section>

      <CorrectionAdminPanel
        billId={bill.id}
        today={today}
        corrections={corrections}
      />
    </AdminShell>
  );
}
