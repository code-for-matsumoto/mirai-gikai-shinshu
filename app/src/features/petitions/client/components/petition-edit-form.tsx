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
  PETITION_RESULTS,
  type PetitionPublishStatus,
  type PetitionResult,
} from "../../shared/types/petition-values.ts";
import { PETITION_RESULT_LABELS } from "../../shared/utils/petition-labels.ts";

export type PetitionEditFormValues = {
  id: number;
  title: string;
  titleSetManually: boolean;
  committeeName: string | null;
  result: PetitionResult | null;
  decidedOn: string | null;
  sourceUrl: string;
  publishStatus: PetitionPublishStatus;
};

/** 請願・陳情の項目の編集。受理番号・区分・会期は取り込みの鍵なので、ここでは変えない。 */
export function PetitionEditForm({
  petition,
}: {
  petition: PetitionEditFormValues;
}) {
  return (
    <ActionForm
      action="/admin/petitions/[id]?save"
      params={{ id: String(petition.id) }}
      label="請願・陳情の編集"
      fields={["title", "committeeName", "result", "decidedOn", "sourceUrl"]}
      className="space-y-4"
    >
      <TextField
        id="petition-title"
        name="title"
        label="件名"
        defaultValue={petition.title}
        required
        maxLength={500}
        multiline
        hint={
          petition.titleSetManually
            ? "手で直した件名です。取り込みで、県議会のページの件名に戻しません。"
            : "私人の名前が入っていたら「（個人名を省略）」に直します。直すと、以後の取り込みで上書きしません。"
        }
      />
      <TextField
        id="petition-committee"
        name="committeeName"
        label="付託された委員会"
        defaultValue={petition.committeeName}
        maxLength={100}
        hint="県議会のページの一覧には載っていないので、取り込みでは入りません。分かるときだけ入れます。"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="petition-result"
          name="result"
          label="審査の結果"
          defaultValue={petition.result}
          emptyLabel="（審査中）"
          options={PETITION_RESULTS.map((result) => ({
            value: result,
            label: PETITION_RESULT_LABELS[result],
          }))}
        />
        <TextField
          id="petition-decided-on"
          name="decidedOn"
          label="決まった日"
          type="date"
          defaultValue={petition.decidedOn}
          hint="本会議で決まった日（取下げは許可された日）。"
        />
      </div>
      <TextField
        id="petition-source-url"
        name="sourceUrl"
        label="出典の URL"
        type="url"
        defaultValue={petition.sourceUrl}
        required
        maxLength={2000}
        hint="県議会サイトの、この請願・陳情が載っているページ。"
      />
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        {petition.publishStatus === "published"
          ? "保存する（公開ページに反映）"
          : "保存する"}
      </SubmitButton>
    </ActionForm>
  );
}
