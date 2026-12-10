import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { CandidateGroupForm } from "#src/features/assembly-site/client/components/candidate-group-form.tsx";
import { DismissedCandidateList } from "#src/features/assembly-site/client/components/dismissed-candidate-list.tsx";
import type { Props } from "./changes.server.ts";

export default function AdminChangesPage({
  shell,
  groups,
  dismissed,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title="変更の候補"
      description={
        <>
          <p>
            公開済みの議案について、県議会サイトの内容が変わったところです。取り込みでは書き換えず、ここで反映するかを決めます。
          </p>
          <p>
            反映すると、議案と公開ページがすぐに変わります。本会議の採決の日は、会期ごとの「全部反映」でまとめて反映できます。
          </p>
        </>
      }
    >
      {groups.length === 0 ? (
        <p className="rounded bg-surface-muted p-4">
          判断待ちの変更の候補はありません。
        </p>
      ) : (
        <div className="space-y-10">
          {groups.map((group) => (
            <CandidateGroupForm
              key={group.sessionId}
              group={group}
              now={nowDate}
            />
          ))}
        </div>
      )}

      <section aria-labelledby="dismissed-heading" className="space-y-3 pt-4">
        <h2 id="dismissed-heading" className="text-lg font-bold">
          反映しないとした候補（最近の20件）
        </h2>
        <p className="text-sm text-ink-muted">
          同じ違いは、取り込みで候補に出なくなっています。取り消すと、判断待ちに戻ります。
        </p>
        <DismissedCandidateList candidates={dismissed} now={nowDate} />
      </section>
    </AdminShell>
  );
}
