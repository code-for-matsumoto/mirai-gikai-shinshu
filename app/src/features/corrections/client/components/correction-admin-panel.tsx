import { Plus } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { Correction } from "#src/features/site-policies/shared/types/policy-document.ts";

/**
 * 議案の画面の「訂正」。訂正の記録を足すフォームと、この議案の記録。
 * 記録は足すだけで、消したり書き換えたりできない（訂正の方針）。
 */
export function CorrectionAdminPanel({
  billId,
  today,
  corrections,
}: {
  billId: number;
  today: string;
  corrections: readonly Correction[];
}) {
  return (
    <section aria-labelledby="bill-corrections-heading" className="space-y-3">
      <h2 id="bill-corrections-heading" className="text-lg font-bold">
        訂正
      </h2>
      <p className="text-sm text-ink-muted">
        事実の誤り・出典の取り違え・中立でない書き方を直したときに足します（誤字やリンク切れの直しは足しません）。議案のページと、訂正の履歴のページに出ます。足した記録は、消したり書き換えたりできません。報告者の名前や
        Issue の番号は書きません。
      </p>
      {corrections.length > 0 && (
        <ol className="divide-y divide-line border-y border-line text-sm">
          {corrections.map((correction, index) => (
            // 記録は消したり書き換えたりしないので、位置をキーにしてよい。
            // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
            <li key={index} className="space-y-1 py-2">
              <p>
                <span className="font-bold">
                  {formatJapaneseDate(correction.date)}
                </span>{" "}
                {correction.summary}
              </p>
              <p className="text-ink-muted">理由: {correction.reason}</p>
            </li>
          ))}
        </ol>
      )}
      <ActionForm
        action="/admin/bills/[id]?addCorrection"
        params={{ id: String(billId) }}
        label="訂正の記録"
        fields={["correctedOn", "summary", "reason"]}
        resetOnSuccess
        confirm={{
          title: "訂正の記録を足しますか",
          body: [
            "議案のページと、訂正の履歴のページに出ます。",
            "足した記録は、あとから消したり書き換えたりできません。",
          ],
          confirmLabel: "足す",
        }}
        className="space-y-3 rounded border border-line p-3"
      >
        <TextField
          id="correction-date"
          name="correctedOn"
          label="直した日"
          type="date"
          defaultValue={today}
          required
        />
        <TextField
          id="correction-summary"
          name="summary"
          label="直した内容（どこを、どう直したか）"
          defaultValue={null}
          required
          maxLength={1000}
          multiline
          hint="例: 補正予算の総額を「12億円」と書いていましたが、正しくは「1億2,000万円」でした。"
        />
        <TextField
          id="correction-reason"
          name="reason"
          label="直した理由"
          defaultValue={null}
          required
          maxLength={500}
          multiline
          hint="例: 利用者からの指摘を受けて、資料で確かめたため。AI の下書きの誤りを見落としたときは、そう書きます。"
        />
        <SubmitButton variant="primary">
          <Plus aria-hidden="true" className="size-4" />
          訂正の記録を足す
        </SubmitButton>
      </ActionForm>
    </section>
  );
}
