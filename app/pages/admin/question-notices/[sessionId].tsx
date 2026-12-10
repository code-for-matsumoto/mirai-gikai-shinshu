import { Link } from "@void/react";
import { CircleAlert } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  QuestionNoticeDraftForms,
  QuestionNoticeWithdrawForm,
} from "#src/features/question-notices/client/components/question-notice-publish-forms.tsx";
import { QuestionNoticeDayList } from "#src/features/question-notices/client/components/question-notice-day-list.tsx";
import { SpeakerLinkForms } from "#src/features/question-notices/client/components/speaker-link-forms.tsx";
import { SessionSummaryList } from "#src/features/question-summaries/client/components/session-summary-list.tsx";
import { SPEAKER_LINK_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";
import type { Props } from "./[sessionId].server.ts";

export default function AdminQuestionNoticeSessionPage({
  shell,
  session,
  draft,
  published,
  snapshots,
  summaries,
  rosterMembers,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title={`発言通告（${session.name}）`}
      actions={
        <Link
          href="/admin/question-notices"
          className="text-sm text-primary underline underline-offset-4"
        >
          発言通告の一覧へ
        </Link>
      }
      description={
        <p>
          名簿の氏名と一致した発言者は、その議員のページに結びつけます。一致しなかった発言者は「確認待ち」です。名簿の議員を選ぶか、「結びつけない」を選んでください（決めたことは、次の版や次の会期でも、同じ表記の氏名に使います）。確認待ちが残っている間は公開できません。
        </p>
      }
    >
      {draft ? (
        <section aria-labelledby="draft-heading" className="space-y-5">
          <h2 id="draft-heading" className="text-lg font-bold">
            判断待ちの下書き
          </h2>
          <div className="space-y-1 text-sm">
            <p>
              発言者{draft.speakerCount}人・質問の項目{draft.topicCount}件・
              {formatJapanDateTime(draft.createdAt, nowDate)}に作成
              {draft.lastConfirmedOn &&
                `・最終確認日 ${formatJapaneseDate(draft.lastConfirmedOn)}`}
            </p>
            <p>
              <ExternalLink href={draft.sourceUrl}>
                県議会のサイトの発言通告のページ
              </ExternalLink>
            </p>
          </div>

          {draft.reviewSpeakers.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-2 font-bold">
                {draft.pendingCount > 0 && (
                  <CircleAlert
                    aria-hidden="true"
                    className="size-4 text-caution"
                  />
                )}
                名簿の氏名と一致しなかった発言者
              </h3>
              {rosterMembers.length === 0 && (
                <p className="text-sm text-caution">
                  名簿を公開していないため、議員を選べません。名簿を公開するか、「結びつけない」を選んでください。
                </p>
              )}
              <SpeakerLinkForms
                snapshotId={draft.id}
                sessionId={session.id}
                speakers={draft.reviewSpeakers}
                rosterMembers={rosterMembers}
              />
            </div>
          )}

          {draft.diff && (
            <div className="space-y-2">
              <h3 className="font-bold">いま公開している版との違い</h3>
              {draft.diff.length === 0 ? (
                <p className="text-sm">
                  発言者と質問の項目に違いはありません（会派の表記などだけが変わりました）。
                </p>
              ) : (
                <ul className="list-disc space-y-0.5 pl-5 text-sm">
                  {draft.diff.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <details className="rounded border border-line p-3">
            <summary className="cursor-pointer font-bold">
              下書きの発言通告をすべて見る
            </summary>
            <div className="mt-3">
              <QuestionNoticeDayList
                days={draft.days}
                headingLevel={3}
                linkMembers={false}
                speakerNote={(item) =>
                  item.memberLink === "roster" ? null : (
                    <span
                      className={
                        item.memberLink === "pending"
                          ? "text-sm font-bold text-caution"
                          : "text-sm text-ink-muted"
                      }
                    >
                      ［{SPEAKER_LINK_LABELS[item.memberLink]}］
                    </span>
                  )
                }
              />
            </div>
          </details>

          <QuestionNoticeDraftForms
            sessionId={session.id}
            snapshotId={draft.id}
            pendingCount={draft.pendingCount}
          />
        </section>
      ) : (
        <p className="rounded bg-surface-muted p-4">
          判断待ちの下書きはありません。
        </p>
      )}

      <section aria-labelledby="published-heading" className="space-y-2">
        <h2 id="published-heading" className="text-lg font-bold">
          いま公開している版
        </h2>
        {published ? (
          <div className="space-y-2 text-sm">
            <p>
              発言者{published.speakerCount}人
              {published.publishedAt &&
                `・${formatJapanDateTime(published.publishedAt, nowDate)}に公開`}
              ・{formatJapanDateTime(published.lastConfirmedAt, nowDate)}
              に県議会のページと同じことを確認
            </p>
            <p>
              <a
                href={published.publicPath}
                className="text-primary underline underline-offset-4"
              >
                公開ページを見る
              </a>
            </p>
            <QuestionNoticeWithdrawForm
              sessionId={session.id}
              snapshotId={published.id}
            />
          </div>
        ) : (
          <p className="text-sm">この会期の発言通告は、公開していません。</p>
        )}
      </section>

      <section
        aria-labelledby="question-summaries-heading"
        className="space-y-2"
      >
        <h2 id="question-summaries-heading" className="text-lg font-bold">
          質問の要約
        </h2>
        <SessionSummaryList
          sessionId={session.id}
          speakers={summaries.speakers}
          orphans={summaries.orphans}
        />
      </section>

      <section aria-labelledby="snapshots-heading" className="space-y-2">
        <h2 id="snapshots-heading" className="text-lg font-bold">
          版の記録（新しい順）
        </h2>
        {snapshots.length === 0 ? (
          <p className="text-sm">まだ版はありません。</p>
        ) : (
          <ul className="divide-y divide-line rounded border border-line text-sm">
            {snapshots.map((snapshot) => (
              <li
                key={snapshot.id}
                className="flex flex-wrap gap-x-3 gap-y-1 p-2"
              >
                <span className="font-bold">版 {snapshot.id}</span>
                <span>{snapshot.statusLabel}</span>
                <span className="text-ink-muted">
                  {formatJapanDateTime(snapshot.createdAt, nowDate)}に作成
                  {snapshot.publishedAt &&
                    `・${formatJapanDateTime(snapshot.publishedAt, nowDate)}に公開`}
                  {snapshot.endedAt &&
                    `・${formatJapanDateTime(snapshot.endedAt, nowDate)}に終了`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
