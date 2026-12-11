import { Link } from "@void/react";
import { ArrowLeft, CircleAlert, Send } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { SessionEditForm } from "#src/features/assembly-sessions/client/components/session-edit-form.tsx";
import type { Props } from "./[id].server.ts";

export default function AdminSessionPage({
  shell,
  session,
  name,
  overview,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title={name}
      description={overview && <p>{overview.period}</p>}
    >
      <p>
        <Link
          href="/admin/sessions"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          会期の一覧に戻る
        </Link>
      </p>

      {overview && (
        <section
          aria-labelledby="session-bills-heading"
          className="space-y-3 rounded bg-surface-muted p-4"
        >
          <h2 id="session-bills-heading" className="font-bold">
            この会期の議案
          </h2>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link
              href={`/admin/bills?session=${session.id}`}
              className="text-primary underline underline-offset-4"
            >
              議案 {overview.bills}件
            </Link>
            <span>
              下書き {overview.drafts}件・公開 {overview.published}件
            </span>
            {overview.pendingCandidates > 0 && (
              <Link
                href="/admin/changes"
                className="inline-flex items-center gap-1 font-bold text-danger underline underline-offset-4"
              >
                <CircleAlert aria-hidden="true" className="size-4" />
                判断待ちの変更の候補 {overview.pendingCandidates}件
              </Link>
            )}
            {overview.bills > 0 && (
              <Link
                href={`/admin/ai-drafts/batch?session=${session.id}`}
                className="text-primary underline underline-offset-4"
              >
                解説の下書きを AI にまとめて作らせる
              </Link>
            )}
          </p>
          {overview.drafts > 0 && (
            <ActionForm
              action="/admin/sessions/[id]?publishDrafts"
              params={{ id: String(session.id) }}
              label="下書きの公開"
              confirm={{
                title: `${name}の下書き${overview.drafts}件を公開しますか`,
                body: [
                  "公開すると、公開ページに出ます。",
                  "あとから1件ずつ非公開（下書き）に戻せます。",
                ],
                confirmLabel: "全部公開する",
              }}
            >
              <SubmitButton variant="primary">
                <Send aria-hidden="true" className="size-4" />
                下書きを全部公開（{overview.drafts}件）
              </SubmitButton>
            </ActionForm>
          )}
        </section>
      )}

      <section aria-labelledby="session-edit-heading" className="space-y-3">
        <h2 id="session-edit-heading" className="text-lg font-bold">
          会期の項目
        </h2>
        <p className="text-sm">
          <ExternalLink href={session.sourceUrl}>
            県議会のページで確かめる
          </ExternalLink>
        </p>
        <SessionEditForm session={session} />
      </section>
    </AdminShell>
  );
}
