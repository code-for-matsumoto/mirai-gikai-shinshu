import { Link } from "@void/react";
import { ArrowLeft, Trash2 } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ThemeEditForm } from "#src/features/themes/client/components/theme-edit-form.tsx";
import type { Props } from "./[id].server.ts";

export default function AdminThemePage({ shell, theme, bills }: Props) {
  return (
    <AdminShell
      shell={shell}
      title={`テーマ「${theme.name}」`}
      description={
        <p>
          公開ページ:{" "}
          <a
            href={`/themes/${theme.slug}`}
            className="text-primary underline underline-offset-4"
          >
            /themes/{theme.slug}
          </a>
          ・付いている議案 {bills.total}件（公開 {bills.published}件）
        </p>
      }
    >
      <p>
        <Link
          href="/admin/themes"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          テーマの一覧に戻る
        </Link>
      </p>

      <section aria-labelledby="theme-edit-heading" className="space-y-3">
        <h2 id="theme-edit-heading" className="text-lg font-bold">
          テーマの項目
        </h2>
        <p className="text-sm text-ink-muted">
          URL に使う名前（{theme.slug}）は、公開ページの URL
          なので変えられません。変えたいときは、新しいテーマを足して議案に付け直し、このテーマを消します。
        </p>
        <ThemeEditForm theme={theme} />
      </section>

      <section
        aria-labelledby="theme-delete-heading"
        className="space-y-3 rounded border border-danger p-4"
      >
        <h2 id="theme-delete-heading" className="text-lg font-bold">
          テーマを消す
        </h2>
        <p className="text-sm">
          消すと、付いている議案{bills.total}
          件から、このテーマが外れます（議案は消えません）。テーマのページ（/themes/
          {theme.slug}）は見られなくなり、元に戻せません。
        </p>
        <ActionForm
          action="/admin/themes/[id]?delete"
          params={{ id: String(theme.id) }}
          label="テーマの削除"
          confirm={{
            title: `テーマ「${theme.name}」を消しますか`,
            body: [
              `付いている議案${bills.total}件（公開 ${bills.published}件）から、このテーマが外れます。議案は消えません。`,
              `テーマのページ（/themes/${theme.slug}）は見られなくなります。元に戻せません。`,
            ],
            confirmLabel: "消す",
            tone: "danger",
          }}
        >
          <SubmitButton variant="danger">
            <Trash2 aria-hidden="true" className="size-4" />
            このテーマを消す
          </SubmitButton>
        </ActionForm>
      </section>
    </AdminShell>
  );
}
