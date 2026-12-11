import { Link } from "@void/react";
import { LoaderCircle, Search } from "lucide-react";
import type { RouteUrl } from "void/routes";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { AiDraftBatchList } from "#src/features/ai-drafts/client/components/ai-draft-batch-list.tsx";
import { AiDraftBatchStartForm } from "#src/features/ai-drafts/client/components/ai-draft-batch-start-form.tsx";
import type { Props } from "./batch.server.ts";

const SELECT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2";

export default function AdminAiDraftBatchPage({
  shell,
  sessions,
  selectedSessionId,
  form,
  running,
  batches,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title={
        form
          ? `AI の下書きをまとめて作らせる（${form.session.name}）`
          : "AI の下書きをまとめて作らせる"
      }
      description={
        <p>
          会期の資料を1回貼ると、選んだ議案ごとに、AI
          が「ふつう」と「くわしく」の下書きの候補を作ります。候補を確かめて解説に取り込み、公開するのは、これまでどおり議案ごとの解説の画面です（まとめて取り込む・まとめて公開する操作はありません）。
        </p>
      }
      actions={
        <Link
          href="/admin/ai-drafts"
          className="text-sm text-primary underline underline-offset-4"
        >
          AI の下書きの記録へ
        </Link>
      }
    >
      <form
        method="get"
        action="/admin/ai-drafts/batch"
        className="grid gap-3 rounded bg-surface-muted p-3 sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <div className="space-y-1">
          <label htmlFor="batch-session" className="block text-sm">
            会期
          </label>
          <select
            id="batch-session"
            name="session"
            defaultValue={selectedSessionId ?? ""}
            className={SELECT_CLASS}
          >
            <option value="">会期を選んでください</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={buttonClassName("secondary")}>
          <Search aria-hidden="true" className="size-4" />
          この会期の議案を出す
        </button>
      </form>

      {!form ? (
        <p className="rounded bg-surface-muted p-4 text-sm">
          会期を選ぶと、その会期の議案と、資料を貼る欄が出ます。
        </p>
      ) : running ? (
        <div className="flex flex-col gap-3 rounded border border-primary bg-surface-muted px-3 py-2 text-sm sm:flex-row sm:items-center">
          <LoaderCircle
            aria-hidden="true"
            className="hidden size-4 shrink-0 animate-spin text-primary sm:block"
          />
          <p className="min-w-0 sm:flex-1">
            この会期の下書きを、まとめて作っているところです。終わるまで、新しく起動できません。
          </p>
          <Link
            href={`/admin/ai-drafts/batches/${running.id}` as RouteUrl}
            className={`${buttonClassName("secondary")} self-start sm:self-auto`}
          >
            進みぐあいを見る
          </Link>
        </div>
      ) : (
        <AiDraftBatchStartForm data={form} />
      )}

      {form && (
        <section aria-labelledby="batch-history-heading" className="space-y-3">
          <h2 id="batch-history-heading" className="text-lg font-bold">
            この会期でまとめて作らせた記録
          </h2>
          <AiDraftBatchList batches={batches} now={new Date(now)} />
        </section>
      )}
    </AdminShell>
  );
}
