import { Link } from "@void/react";
import { Link2, PenLine, RefreshCw, Trash2 } from "lucide-react";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import {
  EXPLANATION_LEVELS,
  type ExplanationLevel,
  type ExplanationPublishAction,
  type ExplanationPublishStatus,
} from "../../shared/types/bill-explanation-values.ts";
import {
  EXPLANATION_LEVEL_LABELS,
  EXPLANATION_PUBLISH_ACTION_LABELS,
} from "../../shared/utils/explanation-labels.ts";
import { ExplanationStatusBadge } from "./explanation-status-badge.tsx";

export type AdminExplanationSummary = {
  level: ExplanationLevel;
  publishStatus: ExplanationPublishStatus;
  headline: string;
  hasUnpublishedChanges: boolean;
};

export type AdminPublishEvent = {
  id: number;
  level: ExplanationLevel;
  action: ExplanationPublishAction;
  actorName: string;
  occurredAt: string;
};

function PreviewControls({
  billId,
  previewUrl,
}: {
  billId: number;
  previewUrl: string | null;
}) {
  const params = { id: String(billId) };
  return (
    <div className="space-y-2">
      <h3 className="font-bold">プレビュー</h3>
      <p className="text-sm text-ink-muted">
        公開の前の議案と解説（保存した内容）を、URL
        を知っている人だけが見られます。キャッシュせず、検索エンジンにも出しません。作り直すと、前の
        URL は使えなくなります。
      </p>
      {previewUrl ? (
        <>
          <p className="text-sm break-all">
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-4"
            >
              {previewUrl}
            </a>
          </p>
          <div className="flex flex-wrap gap-2">
            <ActionForm
              action="/admin/bills/[id]?createPreview"
              params={params}
              label="プレビューの URL"
              confirm={{
                title: "プレビューの URL を作り直しますか",
                body: [
                  "いまの URL は使えなくなります。共有していた人には、新しい URL を伝え直してください。",
                ],
                confirmLabel: "作り直す",
              }}
            >
              <SubmitButton>
                <RefreshCw aria-hidden="true" className="size-4" />
                URL を作り直す
              </SubmitButton>
            </ActionForm>
            <ActionForm
              action="/admin/bills/[id]?deletePreview"
              params={params}
              label="プレビューの URL"
              confirm={{
                title: "プレビューの URL を消しますか",
                body: ["いまの URL では、もう見られなくなります。"],
                confirmLabel: "消す",
                tone: "danger",
              }}
            >
              <SubmitButton variant="danger">
                <Trash2 aria-hidden="true" className="size-4" />
                URL を消す
              </SubmitButton>
            </ActionForm>
          </div>
        </>
      ) : (
        <ActionForm
          action="/admin/bills/[id]?createPreview"
          params={params}
          label="プレビューの URL"
        >
          <SubmitButton>
            <Link2 aria-hidden="true" className="size-4" />
            プレビューの URL を作る
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

function PublishHistory({
  events,
  now,
}: {
  events: readonly AdminPublishEvent[];
  now: string;
}) {
  return (
    <div className="space-y-2">
      <h3 className="font-bold">公開の履歴</h3>
      {events.length === 0 ? (
        <p className="text-sm text-ink-muted">まだありません。</p>
      ) : (
        <ol className="divide-y divide-line border-y border-line text-sm">
          {events.map((event) => (
            <li key={event.id} className="flex flex-wrap gap-x-3 py-2">
              <time dateTime={event.occurredAt}>
                {formatJapanDateTime(event.occurredAt, new Date(now))}
              </time>
              <span>「{EXPLANATION_LEVEL_LABELS[event.level]}」</span>
              <span className="font-bold">
                {EXPLANATION_PUBLISH_ACTION_LABELS[event.action]}
              </span>
              <span className="text-ink-muted">{event.actorName}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** 議案の画面の「解説」。詳しさごとの状態、プレビューの URL、公開の履歴。 */
export function BillExplanationsAdminPanel({
  billId,
  explanations,
  previewUrl,
  events,
  now,
}: {
  billId: number;
  explanations: readonly AdminExplanationSummary[];
  previewUrl: string | null;
  events: readonly AdminPublishEvent[];
  now: string;
}) {
  return (
    <section aria-labelledby="bill-explanations-heading" className="space-y-4">
      <h2 id="bill-explanations-heading" className="text-lg font-bold">
        解説
      </h2>
      <ul className="divide-y divide-line border-y border-line">
        {EXPLANATION_LEVELS.map((level) => {
          const explanation = explanations.find((item) => item.level === level);
          const label = EXPLANATION_LEVEL_LABELS[level];
          return (
            <li
              key={level}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{label}</span>
                  <ExplanationStatusBadge
                    status={explanation?.publishStatus ?? null}
                  />
                  {explanation?.hasUnpublishedChanges && (
                    <span className="text-xs font-bold text-caution">
                      公開していない直しあり
                    </span>
                  )}
                </p>
                {explanation && (
                  <p className="text-sm">{explanation.headline}</p>
                )}
              </div>
              <Link
                href={`/admin/bills/${billId}/explanations/${level}`}
                className={buttonClassName("secondary")}
              >
                <PenLine aria-hidden="true" className="size-4" />
                {explanation ? "直す・公開する" : "書く"}
                <span className="sr-only">（{label}）</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <PreviewControls billId={billId} previewUrl={previewUrl} />
      <PublishHistory events={events} now={now} />
    </section>
  );
}
