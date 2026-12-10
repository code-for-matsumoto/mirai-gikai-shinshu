import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { PetitionCandidateList } from "#src/features/petitions/client/components/petition-candidate-list.tsx";
import { PetitionFilterForm } from "#src/features/petitions/client/components/petition-filter-form.tsx";
import { PetitionPublishList } from "#src/features/petitions/client/components/petition-publish-list.tsx";
import type { Props } from "./index.server.ts";

export default function AdminPetitionsPage({
  shell,
  filter,
  sessions,
  selectedSession,
  items,
  candidates,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title={
        selectedSession ? `請願・陳情（${selectedSession.name}）` : "請願・陳情"
      }
      description={
        <p>
          取り込んだ請願・陳情は下書きで入ります。請願者・陳情者の名前と住所は取り込みません。件名に私人の名前が入っていたら、件名を「（個人名を省略）」に直してから公開してください。
        </p>
      }
    >
      <PetitionFilterForm sessions={sessions} filter={filter} />
      <PetitionCandidateList candidates={candidates} />
      <PetitionPublishList items={items} selectedSession={selectedSession} />
    </AdminShell>
  );
}
