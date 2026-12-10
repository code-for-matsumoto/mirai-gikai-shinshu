import { SignOutButton } from "#src/features/auth/client/components/sign-out-button.tsx";
import { SmokeCheckList } from "#src/features/smoke-check/client/components/smoke-check-list.tsx";
import { SmokeCheckNoteForm } from "#src/features/smoke-check/client/components/smoke-check-note-form.tsx";
import type { Props } from "./index.server.ts";

export default function AdminPage({ adminName, smokeChecks }: Props) {
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">管理画面</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-ink-muted">{adminName}</span>
          <SignOutButton />
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-bold">記録を追加する</h2>
        <p className="text-sm text-ink-muted">
          DB に書き込み、公開ページのキャッシュを消します。
        </p>
        <SmokeCheckNoteForm
          action="/admin?record"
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
          action="/admin?startWorkflow"
          inputLabel="Workflow に渡す内容"
          submitLabel="起動"
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">最近の記録</h2>
        <SmokeCheckList smokeChecks={smokeChecks} />
      </section>
    </div>
  );
}
