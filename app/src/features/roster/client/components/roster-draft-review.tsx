import { CircleAlert, EyeOff, Send } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { RosterSourceView } from "../../server/services/public-roster-pages.ts";
import type { RosterDiffSection } from "../../shared/utils/diff-roster.ts";
import type {
  CommitteeGroup,
  DistrictView,
  FactionView,
} from "../../shared/utils/roster-views.ts";

export type RosterDraftView = {
  id: number;
  sources: RosterSourceView;
  warnings: string[];
  diff: RosterDiffSection[];
  factions: FactionView[];
  districts: DistrictView[];
  committees: CommitteeGroup[];
};

/**
 * 名簿の下書きの版を確かめる画面の本体。いま公開している版との違い、
 * 名簿どうしの食い違い（warnings）、版の中身の全部を出し、公開する・しないを選ぶ。
 */
export function RosterDraftReview({ draft }: { draft: RosterDraftView }) {
  return (
    <section aria-labelledby="draft-heading" className="space-y-5">
      <h2 id="draft-heading" className="text-lg font-bold">
        判断待ちの下書き
      </h2>
      <p className="text-sm">
        党派別議員名簿 {formatJapaneseDate(draft.sources.factionAsOf)}現在
        {draft.sources.districtUpdatedOn &&
          `・選挙区別議員名簿の更新日 ${formatJapaneseDate(draft.sources.districtUpdatedOn)}`}
        {draft.sources.committeeUpdatedOn &&
          `・委員会別議員名簿の更新日 ${formatJapaneseDate(draft.sources.committeeUpdatedOn)}`}
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <li>
          <ExternalLink href={draft.sources.factionSourceUrl}>
            党派別議員名簿
          </ExternalLink>
        </li>
        <li>
          <ExternalLink href={draft.sources.districtSourceUrl}>
            選挙区別議員名簿
          </ExternalLink>
        </li>
        <li>
          <ExternalLink href={draft.sources.committeeSourceUrl}>
            委員会別議員名簿
          </ExternalLink>
        </li>
      </ul>

      {draft.warnings.length > 0 && (
        <div className="space-y-2 rounded border border-caution-line bg-caution-surface p-3 text-sm text-caution">
          <p className="flex items-center gap-2 font-bold">
            <CircleAlert aria-hidden="true" className="size-4" />
            確かめてほしいこと（{draft.warnings.length}件）
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {draft.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-bold">いま公開している名簿との違い</h3>
        {draft.diff.length === 0 ? (
          <p className="text-sm">
            違いはありません（ページの更新日などだけが変わりました）。
          </p>
        ) : (
          draft.diff.map((section) => (
            <div key={section.title} className="space-y-1">
              <h4 className="text-sm font-bold">{section.title}</h4>
              <ul className="list-disc space-y-0.5 pl-5 text-sm">
                {section.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      <details className="rounded border border-line p-3">
        <summary className="cursor-pointer font-bold">
          下書きの名簿をすべて見る
        </summary>
        <div className="mt-3 space-y-4 text-sm">
          <div className="space-y-1">
            <h4 className="font-bold">会派</h4>
            <ul className="space-y-1">
              {draft.factions.map((faction) => (
                <li key={faction.name}>
                  {faction.name}（{faction.shortName ?? "略称なし"}・
                  {faction.listedCount}人）:{" "}
                  {faction.members
                    .map((member) =>
                      member.role
                        ? `${member.name}（${member.role}）`
                        : member.name
                    )
                    .join("、")}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <h4 className="font-bold">選挙区と議員</h4>
            <ul className="space-y-1">
              {draft.districts.map((district) => (
                <li key={district.slug}>
                  {district.name}（定数{district.seats}・{district.slug}）:{" "}
                  {district.members
                    .map(
                      (member) =>
                        `${member.name}［${member.kana}・${member.slug}］`
                    )
                    .join("、")}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <h4 className="font-bold">委員会</h4>
            <ul className="space-y-1">
              {draft.committees.flatMap((group) =>
                group.committees.map((committee) => (
                  <li key={committee.name}>
                    {committee.name}（{group.label}・定数{committee.seats}
                    {committee.vacancies > 0 && `・欠員${committee.vacancies}`}
                    ）: 委員長{" "}
                    {committee.chair.map((m) => m.name).join("、") || "なし"}
                    ・副委員長{" "}
                    {committee.viceChair.map((m) => m.name).join("、") ||
                      "なし"}
                    ・委員 {committee.members.map((m) => m.name).join("、")}
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </details>

      <div className="flex flex-wrap gap-2 rounded bg-surface-muted p-3">
        <ActionForm
          action="/admin/roster?publish"
          label="名簿の公開"
          fields={["snapshotId"]}
        >
          <input type="hidden" name="snapshotId" value={draft.id} />
          <SubmitButton variant="primary">
            <Send aria-hidden="true" className="size-4" />
            この名簿を公開する
          </SubmitButton>
        </ActionForm>
        <ActionForm
          action="/admin/roster?discard"
          label="名簿を公開しない"
          fields={["snapshotId"]}
          confirm={{
            title: "この名簿の版を「公開しない」にしますか",
            body: [
              "公開ページの名簿は、いまのまま変わりません。",
              "同じ内容の名簿は、次の取り込みから下書きになりません。県議会サイトの名簿が変われば、新しい下書きができます。",
            ],
            confirmLabel: "公開しない",
            tone: "danger",
          }}
        >
          <input type="hidden" name="snapshotId" value={draft.id} />
          <SubmitButton variant="danger">
            <EyeOff aria-hidden="true" className="size-4" />
            公開しない
          </SubmitButton>
        </ActionForm>
      </div>
    </section>
  );
}
