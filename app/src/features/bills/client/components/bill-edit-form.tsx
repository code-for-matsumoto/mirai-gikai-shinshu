import { Save } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import {
  SelectField,
  TextField,
} from "#src/features/admin/client/components/fields.tsx";
import {
  BILL_KINDS,
  BILL_RESULTS,
  type BillKind,
  type BillNumberSeries,
  type BillResult,
} from "../../shared/types/bill-values.ts";
import {
  BILL_KIND_LABELS,
  BILL_RESULT_LABELS,
} from "../../shared/utils/bill-labels.ts";

export type BillEditFormValues = {
  id: number;
  numberSeries: BillNumberSeries;
  title: string;
  kind: BillKind;
  kindSetManually: boolean;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
  sourceUrl: string;
  publishStatus: "draft" | "published";
};

/** 議案の項目の編集。番号と提出者は取り込みの鍵なので、ここでは変えない。 */
export function BillEditForm({ bill }: { bill: BillEditFormValues }) {
  return (
    <ActionForm
      action="/admin/bills/[id]?save"
      params={{ id: String(bill.id) }}
      label="議案の編集"
      fields={[
        "title",
        "kind",
        "submittingCommittee",
        "introducedOn",
        "decidedOn",
        "result",
        "sourceUrl",
      ]}
      className="space-y-4"
    >
      <TextField
        id="bill-title"
        name="title"
        label="件名"
        defaultValue={bill.title}
        required
        maxLength={500}
        multiline
      />
      <SelectField
        id="bill-kind"
        name="kind"
        label="種類"
        defaultValue={bill.kind}
        options={BILL_KINDS.map((kind) => ({
          value: kind,
          label: BILL_KIND_LABELS[kind],
        }))}
        hint={
          bill.kindSetManually
            ? "手で直した種類です。取り込みで上書きしません。"
            : "件名から自動で判断した種類です。直すと、以後の取り込みで上書きしません。"
        }
      />
      {bill.numberSeries === "committee" && (
        <TextField
          id="bill-committee"
          name="submittingCommittee"
          label="提出した委員会"
          defaultValue={bill.submittingCommittee}
          maxLength={100}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          id="bill-introduced-on"
          name="introducedOn"
          label="上程日"
          type="date"
          defaultValue={bill.introducedOn}
        />
        <TextField
          id="bill-decided-on"
          name="decidedOn"
          label="議決日"
          type="date"
          defaultValue={bill.decidedOn}
        />
        <SelectField
          id="bill-result"
          name="result"
          label="議決の結果"
          defaultValue={bill.result}
          emptyLabel="（まだない）"
          options={BILL_RESULTS.map((result) => ({
            value: result,
            label: BILL_RESULT_LABELS[result],
          }))}
        />
      </div>
      <p className="text-sm text-ink-muted">
        議決日と議決の結果は、両方入れるか、両方空にします。
      </p>
      <TextField
        id="bill-source-url"
        name="sourceUrl"
        label="出典の URL"
        type="url"
        defaultValue={bill.sourceUrl}
        required
        maxLength={2000}
        hint="県議会サイトの、この議案が載っているページ。"
      />
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        {bill.publishStatus === "published"
          ? "保存する（公開ページに反映）"
          : "保存する"}
      </SubmitButton>
    </ActionForm>
  );
}
