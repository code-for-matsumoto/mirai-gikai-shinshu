import { Form, useForm } from "@void/react";
import { auth } from "void/client";
import { formatCheckedAt } from "../../src/features/smoke-check/shared/utils/format-checked-at";
import type { Props } from "./index.server";

export default function AdminPage({ adminName, smokeChecks }: Props) {
  const recordForm = useForm("/admin?record", { note: "" });
  const workflowForm = useForm("/admin?startWorkflow", { note: "" });

  async function handleSignOut() {
    await auth.signOut();
    window.location.assign("/admin/login");
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">管理画面</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-ink-muted">{adminName}</span>
          <button
            type="button"
            className="rounded border border-line px-3 py-1"
            onClick={handleSignOut}
          >
            ログアウト
          </button>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-bold">記録を追加する</h2>
        <p className="text-sm text-ink-muted">
          DB に書き込み、公開ページのキャッシュを消します。
        </p>
        <Form form={recordForm} className="flex gap-2">
          <input
            name="note"
            aria-label="記録の内容"
            required
            maxLength={200}
            className="flex-1 rounded border border-line px-3 py-2"
            value={recordForm.data.note}
            onChange={(event) => recordForm.setData("note", event.target.value)}
          />
          <button
            type="submit"
            disabled={recordForm.pending}
            className="rounded bg-primary px-4 py-2 text-primary-ink disabled:opacity-60"
          >
            追加
          </button>
        </Form>
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">Workflow を起動する</h2>
        <p className="text-sm text-ink-muted">
          開始と終了を DB に書き、最後に公開ページのキャッシュを消します。
        </p>
        <Form form={workflowForm} className="flex gap-2">
          <input
            name="note"
            aria-label="Workflow に渡す内容"
            required
            maxLength={200}
            className="flex-1 rounded border border-line px-3 py-2"
            value={workflowForm.data.note}
            onChange={(event) =>
              workflowForm.setData("note", event.target.value)
            }
          />
          <button
            type="submit"
            disabled={workflowForm.pending}
            className="rounded bg-primary px-4 py-2 text-primary-ink disabled:opacity-60"
          >
            起動
          </button>
        </Form>
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">最近の記録</h2>
        <ul className="divide-y divide-line border-y border-line">
          {smokeChecks.map((check) => (
            <li key={check.id} className="flex gap-3 py-2 text-sm">
              <span className="w-24 shrink-0 text-ink-muted">
                {check.source}
              </span>
              <span className="flex-1">{check.note}</span>
              <time className="shrink-0 text-ink-muted">
                {formatCheckedAt(check.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
