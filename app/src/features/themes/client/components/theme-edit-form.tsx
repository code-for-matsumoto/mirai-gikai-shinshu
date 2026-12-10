import { Plus, Save } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import {
  THEME_DESCRIPTION_MAX_LENGTH,
  THEME_NAME_MAX_LENGTH,
  THEME_SLUG_MAX_LENGTH,
} from "../../shared/types/theme-values.ts";

/*
 * 管理画面のテーマのフォーム（足す・直す）。
 * slug（URL に使う名前）は足すときだけ決め、あとから変えない（公開ページの URL が変わるため）。
 */

function CommonFields({
  idPrefix,
  values,
}: {
  idPrefix: string;
  values: { name: string; description: string; sortOrder: number };
}) {
  return (
    <>
      <TextField
        id={`${idPrefix}-name`}
        name="name"
        label="名前"
        defaultValue={values.name}
        required
        maxLength={THEME_NAME_MAX_LENGTH}
        hint={`${THEME_NAME_MAX_LENGTH}文字まで。トップのボタンとテーマのページの見出しに出ます。`}
      />
      <TextField
        id={`${idPrefix}-description`}
        name="description"
        label="短い説明"
        defaultValue={values.description}
        multiline
        rows={2}
        maxLength={THEME_DESCRIPTION_MAX_LENGTH}
        hint={`${THEME_DESCRIPTION_MAX_LENGTH}文字まで。どんな議案に付けるテーマかを、利用者向けに書きます。評価や意見は書きません。`}
      />
      <TextField
        id={`${idPrefix}-sort-order`}
        name="sortOrder"
        label="並び順"
        defaultValue={values.sortOrder}
        inputMode="numeric"
        required
        hint="小さい数ほど先に出ます（0〜9999）。同じ数なら、先に足したものが先です。"
      />
    </>
  );
}

/** テーマを足すフォーム。 */
export function ThemeCreateForm({ nextSortOrder }: { nextSortOrder: number }) {
  return (
    <ActionForm
      action="/admin/themes?create"
      label="テーマの追加"
      fields={["slug", "name", "description", "sortOrder"]}
      resetOnSuccess
      className="space-y-4"
    >
      <TextField
        id="theme-new-slug"
        name="slug"
        label="URL に使う名前"
        defaultValue=""
        required
        maxLength={THEME_SLUG_MAX_LENGTH}
        hint="英小文字・数字とハイフン（例: agriculture）。公開ページの URL（/themes/agriculture）になり、あとから変えられません。"
      />
      <CommonFields
        idPrefix="theme-new"
        values={{ name: "", description: "", sortOrder: nextSortOrder }}
      />
      <SubmitButton variant="primary">
        <Plus aria-hidden="true" className="size-4" />
        テーマを足す
      </SubmitButton>
    </ActionForm>
  );
}

/** テーマを直すフォーム。 */
export function ThemeEditForm({
  theme,
}: {
  theme: {
    id: number;
    name: string;
    description: string;
    sortOrder: number;
  };
}) {
  return (
    <ActionForm
      action="/admin/themes/[id]?save"
      params={{ id: String(theme.id) }}
      label="テーマの編集"
      fields={["name", "description", "sortOrder"]}
      className="space-y-4"
    >
      <CommonFields idPrefix="theme-edit" values={theme} />
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        保存する
      </SubmitButton>
    </ActionForm>
  );
}
