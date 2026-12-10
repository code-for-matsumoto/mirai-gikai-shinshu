import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { SmokeCheckList } from "#src/features/smoke-check/client/components/smoke-check-list.tsx";
import { SmokeCheckNoteForm } from "#src/features/smoke-check/client/components/smoke-check-note-form.tsx";
import type { Props } from "./smoke-check.server.ts";

export default function AdminSmokeCheckPage({ shell, smokeChecks }: Props) {
  return (
    <AdminShell
      shell={shell}
      title="疎通確認"
      description={
        <p>
          DB・公開ページのキャッシュ・Workflow
          が動くことを確かめるための、仮のページです。
        </p>
      }
    >
      <section className="space-y-3">
        <h2 className="font-bold">記録を追加する</h2>
        <p className="text-sm text-ink-muted">
          DB に書き込み、公開ページのキャッシュを消します。
        </p>
        <SmokeCheckNoteForm
          action="/admin/smoke-check?record"
          inputLabel="記録の内容"
          submitLabel="追加"
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">Workflow を起動する</h2>
        <p className="text-sm text-ink-muted">
          開始と終了を DB に書き、最後に公開ページのキャッシュを消します。
        </p>
        <SmokeCheckNoteForm
          action="/admin/smoke-check?startWorkflow"
          inputLabel="Workflow に渡す内容"
          submitLabel="起動"
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">最近の記録</h2>
        <SmokeCheckList smokeChecks={smokeChecks} />
      </section>
    </AdminShell>
  );
}
