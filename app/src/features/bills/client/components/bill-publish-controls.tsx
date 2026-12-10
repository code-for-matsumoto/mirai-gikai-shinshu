import { EyeOff, Send } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import type { BillPublishStatus } from "../../shared/types/bill-values.ts";
import { PublishStatusBadge } from "./publish-status-badge.tsx";

/**
 * 議案の公開の状態と、切り替えのボタン。非公開にすると公開ページから外れるので、確認をはさむ。
 */
export function BillPublishControls({
  billId,
  billLabel,
  status,
}: {
  billId: number;
  billLabel: string;
  status: BillPublishStatus;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded bg-surface-muted p-3">
      <p className="flex items-center gap-2">
        <span className="text-sm">公開の状態:</span>
        <PublishStatusBadge status={status} />
      </p>
      {status === "draft" ? (
        <ActionForm
          action="/admin/bills/[id]?publish"
          params={{ id: String(billId) }}
          label="公開"
        >
          <SubmitButton variant="primary">
            <Send aria-hidden="true" className="size-4" />
            公開する
          </SubmitButton>
        </ActionForm>
      ) : (
        <ActionForm
          action="/admin/bills/[id]?unpublish"
          params={{ id: String(billId) }}
          label="非公開"
          confirm={{
            title: "この議案を非公開（下書き）にしますか",
            body: [
              `${billLabel}を、公開ページから外します。`,
              "外したあとも、もう一度公開できます。",
            ],
            confirmLabel: "非公開にする",
            tone: "danger",
          }}
        >
          <SubmitButton variant="danger">
            <EyeOff aria-hidden="true" className="size-4" />
            非公開（下書き）に戻す
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
