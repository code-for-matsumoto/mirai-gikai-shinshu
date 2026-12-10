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
  ASSEMBLY_SESSION_KINDS,
  type AssemblySessionKind,
} from "../../shared/types/assembly-session-values.ts";
import { ASSEMBLY_SESSION_KIND_LABELS } from "../../shared/utils/assembly-session-labels.ts";

export type SessionEditFormValues = {
  id: number;
  kind: AssemblySessionKind;
  year: number;
  month: number;
  sessionNumber: number | null;
  openedOn: string | null;
  closedOn: string | null;
  sourceUrl: string;
};

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

/** 会期の編集。種別・年・月は、会期の名前と、取り込みで会期を見分ける鍵になる。 */
export function SessionEditForm({
  session,
}: {
  session: SessionEditFormValues;
}) {
  return (
    <ActionForm
      action="/admin/sessions/[id]?save"
      params={{ id: String(session.id) }}
      label="会期の編集"
      fields={[
        "kind",
        "year",
        "month",
        "sessionNumber",
        "openedOn",
        "closedOn",
        "sourceUrl",
      ]}
      className="space-y-4"
    >
      <p className="rounded border border-caution-line bg-caution-surface p-3 text-sm text-caution">
        種別・年・月は、取り込みで県議会サイトの会期と結びつける鍵です。県議会サイトの名前とずれると、次の取り込みで別の会期が作られます。まちがいを直すときだけ変えてください。
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="session-kind"
          name="kind"
          label="種別"
          defaultValue={session.kind}
          options={ASSEMBLY_SESSION_KINDS.map((kind) => ({
            value: kind,
            label: ASSEMBLY_SESSION_KIND_LABELS[kind],
          }))}
        />
        <TextField
          id="session-year"
          name="year"
          label="年（西暦）"
          defaultValue={session.year}
          inputMode="numeric"
          required
          hint="令和8年なら 2026"
        />
        <SelectField
          id="session-month"
          name="month"
          label="月"
          defaultValue={session.month}
          options={MONTHS.map((month) => ({
            value: month,
            label: `${month}月`,
          }))}
        />
      </div>
      <TextField
        id="session-number"
        name="sessionNumber"
        label="回次"
        defaultValue={session.sessionNumber}
        inputMode="numeric"
        hint="第446回なら 446。会議録が出るまで分からないときは空のまま。"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="session-opened-on"
          name="openedOn"
          label="開会日"
          type="date"
          defaultValue={session.openedOn}
        />
        <TextField
          id="session-closed-on"
          name="closedOn"
          label="閉会日"
          type="date"
          defaultValue={session.closedOn}
        />
      </div>
      <TextField
        id="session-source-url"
        name="sourceUrl"
        label="出典の URL"
        type="url"
        defaultValue={session.sourceUrl}
        required
        maxLength={2000}
        hint="県議会サイトの、この会期のページ。"
      />
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        保存する
      </SubmitButton>
    </ActionForm>
  );
}
