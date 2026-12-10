import { Link } from "@void/react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { FetchRecordList } from "#src/features/assembly-site/client/components/fetch-record-list.tsx";
import { ImportRunList } from "#src/features/assembly-site/client/components/import-run-list.tsx";
import { ImportStartForms } from "#src/features/assembly-site/client/components/import-start-forms.tsx";
import { RosterImportForm } from "#src/features/assembly-site/client/components/roster-import-form.tsx";
import { useRefreshWhile } from "#src/features/assembly-site/client/hooks/use-refresh-while.ts";
import type { Props } from "./imports.server.ts";

const TAB_CLASS =
  "inline-flex min-h-11 items-center rounded border px-3 text-sm aria-[current=page]:border-primary aria-[current=page]:font-bold aria-[current=page]:text-primary border-line-strong";

export default function AdminImportsPage({
  shell,
  runs,
  running,
  records,
  problemsOnly,
  years,
  now,
}: Props) {
  // 実行中は、終わったことが分かるように、数秒ごとに読み直す。
  useRefreshWhile(running);
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title="取り込み"
      description={
        <p>
          県議会サイトから会期と議案、会派・議員・委員会の名簿を読みます。ふだんは定期実行（議案は毎日7時と17時、名簿は毎日12時ごろ）に任せ、すぐに読みたいときや、過去の会期を取り込むときに使います。新しい議案は下書きとして入り、公開済みの議案の変わったところは「変更の候補」に出ます。名簿の変わったところは「名簿」の画面に下書きとして出ます。
        </p>
      }
    >
      {running && (
        <p className="rounded border border-primary p-3 text-sm">
          取り込みを実行中です。終わるまで、次の取り込みは起動できません（数分かかります）。この画面は自動で更新されます。
        </p>
      )}

      <ImportStartForms running={running} years={years} />
      <RosterImportForm running={running} />

      <section aria-labelledby="runs-heading" className="space-y-3">
        <h2 id="runs-heading" className="text-lg font-bold">
          最近の実行
        </h2>
        <ImportRunList runs={runs} now={nowDate} />
      </section>

      <section aria-labelledby="records-heading" className="space-y-3">
        <h2 id="records-heading" className="text-lg font-bold">
          取得の記録（最近の50件）
        </h2>
        <nav aria-label="取得の記録の絞り込み" className="flex gap-2">
          <Link
            href="/admin/imports"
            className={TAB_CLASS}
            aria-current={problemsOnly ? undefined : "page"}
          >
            すべて
          </Link>
          <Link
            href="/admin/imports?problems=1"
            className={TAB_CLASS}
            aria-current={problemsOnly ? "page" : undefined}
          >
            失敗したものだけ
          </Link>
        </nav>
        <p className="text-sm text-ink-muted">
          「読めなかった」は、県議会サイトのページの形が変わった可能性があります。続くときは、開発の担当に知らせてください。
        </p>
        <FetchRecordList
          records={records}
          now={nowDate}
          problemsOnly={problemsOnly}
        />
      </section>
    </AdminShell>
  );
}
