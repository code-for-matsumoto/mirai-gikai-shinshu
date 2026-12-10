import { Link } from "@void/react";
import { Save, Star, StarOff } from "lucide-react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";

/**
 * 議案の編集の画面の「テーマと注目」。
 * - テーマ: チェックしたテーマを付ける（外したものは外れる）。チェックは非制御にし、
 *   画面の JavaScript が動き出す前に変えたものも送る
 * - 注目の議案: トップの「注目の議案」に出すかどうか。公開している議案だけが出る
 */
export function BillThemesPanel({
  billId,
  billLabel,
  themes,
  selectedThemeIds,
  featuredAt,
  published,
}: {
  billId: number;
  billLabel: string;
  themes: { id: number; name: string }[];
  selectedThemeIds: number[];
  /** 注目の議案に指定した日時（表示用の文）。指定していなければ null。 */
  featuredAt: string | null;
  published: boolean;
}) {
  const selected = new Set(selectedThemeIds);
  return (
    <section aria-labelledby="bill-themes-heading" className="space-y-4">
      <h2 id="bill-themes-heading" className="text-lg font-bold">
        テーマと注目
      </h2>

      <ActionForm
        action="/admin/bills/[id]?saveThemes"
        params={{ id: String(billId) }}
        label="テーマ"
        fields={["themeIds"]}
        className="space-y-3"
      >
        <fieldset className="space-y-2">
          <legend className="font-bold">テーマ</legend>
          <p className="text-sm text-ink-muted">
            議案の内容に関わるテーマにチェックします。公開している議案は、テーマのページとトップの件数に出ます。テーマは
            <Link
              href="/admin/themes"
              className="text-primary underline underline-offset-4"
            >
              テーマ・注目の画面
            </Link>
            で足せます。
          </p>
          {themes.length === 0 ? (
            <p className="text-sm">テーマがまだありません。</p>
          ) : (
            <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-3">
              {themes.map((theme) => {
                const id = `bill-theme-${theme.id}`;
                return (
                  <li key={theme.id} className="flex items-center gap-2">
                    <input
                      id={id}
                      type="checkbox"
                      name="themeIds[]"
                      value={theme.id}
                      defaultChecked={selected.has(theme.id)}
                      className="size-5 shrink-0"
                    />
                    <label htmlFor={id} className="min-h-11 py-2.5">
                      {theme.name}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <FieldError name="themeIds" />
        </fieldset>
        <SubmitButton>
          <Save aria-hidden="true" className="size-4" />
          テーマを保存する
        </SubmitButton>
      </ActionForm>

      <div className="space-y-2 rounded bg-surface-muted p-3">
        <p className="font-bold">注目の議案</p>
        {featuredAt ? (
          <>
            <p className="text-sm">
              {featuredAt}に、注目の議案にしました。
              {published
                ? "トップの「注目の議案」に、新しく指定した順に6件まで出ます。"
                : "下書きのあいだは、トップに出ません。公開すると出ます。"}
            </p>
            <ActionForm
              action="/admin/bills/[id]?unfeature"
              params={{ id: String(billId) }}
              label="注目の議案から外す"
              confirm={{
                title: "注目の議案から外しますか",
                body: [`${billLabel}を、トップの「注目の議案」から外します。`],
                confirmLabel: "外す",
              }}
            >
              <SubmitButton>
                <StarOff aria-hidden="true" className="size-4" />
                注目の議案から外す
              </SubmitButton>
            </ActionForm>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-muted">
              暮らしへの関わりが大きい議案などを、トップの「注目の議案」に出せます。運営者の編集上の判断で選びます（議案の良し悪しの評価ではありません）。
            </p>
            <ActionForm
              action="/admin/bills/[id]?feature"
              params={{ id: String(billId) }}
              label="注目の議案にする"
            >
              <SubmitButton>
                <Star aria-hidden="true" className="size-4" />
                注目の議案にする
              </SubmitButton>
            </ActionForm>
          </>
        )}
      </div>
    </section>
  );
}
