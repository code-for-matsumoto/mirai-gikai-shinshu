import { Play } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";

/**
 * 会派・議員・委員会の名簿の取り込みを手で起動するフォーム。
 * 実行中は押せなくする（サーバーの側でも、実行中なら起動しない）。
 */
export function RosterImportForm({ running }: { running: boolean }) {
  return (
    <section
      aria-labelledby="import-roster-heading"
      className="space-y-3 rounded border border-line p-4"
    >
      <h2 id="import-roster-heading" className="font-bold">
        名簿を読む
      </h2>
      <p className="text-sm text-ink-muted">
        議員の紹介のページから、党派別・選挙区別・委員会別の議員名簿を読みます（4ページ）。定期実行は毎日12時ごろです。名簿が変わっていれば下書きができるので、「名簿」の画面で確かめて公開してください。
      </p>
      <ActionForm action="/admin/imports?startRoster" label="名簿の取り込み">
        <fieldset disabled={running}>
          <SubmitButton variant="primary">
            <Play aria-hidden="true" className="size-4" />
            名簿を読む
          </SubmitButton>
        </fieldset>
      </ActionForm>
    </section>
  );
}
