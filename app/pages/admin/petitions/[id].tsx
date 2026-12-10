import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { PetitionCandidatePanel } from "#src/features/petitions/client/components/petition-candidate-list.tsx";
import { PetitionEditForm } from "#src/features/petitions/client/components/petition-edit-form.tsx";
import { PetitionPublishControls } from "#src/features/petitions/client/components/petition-publish-controls.tsx";
import { PETITION_KIND_LABELS } from "#src/features/petitions/shared/utils/petition-labels.ts";
import type { Props } from "./[id].server.ts";

export default function AdminPetitionPage({
  shell,
  petition,
  session,
  publicPath,
  candidate,
  now,
}: Props) {
  const petitionLabel = `${petition.numberLabel} ${petition.title}`;
  return (
    <AdminShell
      shell={shell}
      title={petitionLabel}
      description={
        <p>
          {session.name}・{PETITION_KIND_LABELS[petition.kind]}・最終更新{" "}
          {formatJapanDateTime(petition.updatedAt, new Date(now))}
        </p>
      }
    >
      <p>
        <Link
          href={`/admin/petitions?session=${session.id}`}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}の請願・陳情の一覧に戻る
        </Link>
      </p>

      <PetitionPublishControls
        petitionId={petition.id}
        petitionLabel={petitionLabel}
        status={petition.publishStatus}
      />

      {publicPath && (
        <p className="text-sm">
          <a
            href={publicPath}
            className="text-primary underline underline-offset-4"
          >
            公開ページを見る
          </a>
        </p>
      )}

      {candidate && (
        <PetitionCandidatePanel
          petitionId={petition.id}
          candidate={candidate}
        />
      )}

      <section aria-labelledby="petition-edit-heading" className="space-y-3">
        <h2 id="petition-edit-heading" className="text-lg font-bold">
          項目
        </h2>
        <p className="text-sm">
          <ExternalLink href={petition.sourceUrl}>
            県議会のページで確かめる
          </ExternalLink>
        </p>
        <p className="text-sm text-ink-muted">
          請願者・陳情者の名前と住所は、取り込まず、どこにも保存しません。ここにも入れないでください。
        </p>
        <PetitionEditForm petition={petition} />
      </section>
    </AdminShell>
  );
}
