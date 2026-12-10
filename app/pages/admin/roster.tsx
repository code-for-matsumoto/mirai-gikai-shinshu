import { Link } from "@void/react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { RosterDraftReview } from "#src/features/roster/client/components/roster-draft-review.tsx";
import type { Props } from "./roster.server.ts";

export default function AdminRosterPage({
  shell,
  draft,
  current,
  snapshots,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title="名簿"
      description={
        <p>
          県議会サイトの党派別・選挙区別・委員会別の議員名簿から作った、会派・議員・委員会の名簿です。名簿が変わると、取り込み（毎日12時ごろ、または「取り込み」の画面）が下書きを作ります。いま公開している名簿との違いと、確かめてほしいことを見てから公開してください。
        </p>
      }
    >
      {draft ? (
        <RosterDraftReview draft={draft} />
      ) : (
        <p className="rounded bg-surface-muted p-4">
          判断待ちの下書きはありません。すぐに県議会サイトの名簿を読むときは、
          <Link
            href="/admin/imports"
            className="text-primary underline underline-offset-4"
          >
            取り込み
          </Link>
          の画面の「名簿を読む」を押してください。
        </p>
      )}

      <section aria-labelledby="current-heading" className="space-y-2">
        <h2 id="current-heading" className="text-lg font-bold">
          いま公開している名簿
        </h2>
        {current ? (
          <div className="space-y-1 text-sm">
            <p>
              党派別議員名簿 {formatJapaneseDate(current.sources.factionAsOf)}
              現在・会派{current.counts.factions}（無所属を含む）・選挙区
              {current.counts.districts}・議員{current.counts.members}人・委員会
              {current.counts.committees}
            </p>
            {current.publishedAt && (
              <p className="text-ink-muted">
                {formatJapanDateTime(current.publishedAt, nowDate)} に公開
              </p>
            )}
            <p>
              <Link
                href="/members"
                className="text-primary underline underline-offset-4"
              >
                公開ページ（議員の一覧）を見る
              </Link>
            </p>
          </div>
        ) : (
          <p className="text-sm">まだ名簿を公開していません。</p>
        )}
      </section>

      <section aria-labelledby="snapshots-heading" className="space-y-2">
        <h2 id="snapshots-heading" className="text-lg font-bold">
          名簿の版の記録（新しい順）
        </h2>
        {snapshots.length === 0 ? (
          <p className="text-sm">まだ版はありません。</p>
        ) : (
          <ul className="divide-y divide-line rounded border border-line text-sm">
            {snapshots.map((snapshot) => (
              <li
                key={snapshot.id}
                className="flex flex-wrap gap-x-4 gap-y-1 p-3"
              >
                <span className="font-bold">{snapshot.statusLabel}</span>
                <span>
                  {formatJapaneseDate(snapshot.factionAsOf)}現在の党派別議員名簿
                </span>
                <span className="text-ink-muted">
                  {formatJapanDateTime(snapshot.createdAt, nowDate)} に作成
                  {snapshot.publishedAt &&
                    `・${formatJapanDateTime(snapshot.publishedAt, nowDate)} に公開`}
                  ・最後に確かめた日時{" "}
                  {formatJapanDateTime(snapshot.lastConfirmedAt, nowDate)}
                </span>
                {snapshot.warnings > 0 && (
                  <span className="text-caution">
                    確かめてほしいこと{snapshot.warnings}件
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
