import { Link } from "@void/react";
import type { ReactNode } from "react";
import { formatMonthDayWithWeekday } from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { memberHref } from "#src/features/roster/shared/utils/public-roster-paths.ts";
import { QUESTION_KIND_LABELS } from "../../shared/utils/question-notice-labels.ts";
import {
  type QuestionNoticeDay,
  type QuestionNoticeItem,
  questionDayAnchor,
} from "../../shared/utils/question-notice-views.ts";

/**
 * 発言通告を、日ごと・種類ごとに、発言順位の順で並べる。
 * 議員の名前は、議員のページに結びつけたもの（memberSlug がある）だけをリンクにする。
 * speakerNote は、管理画面で結びつけの状態を添えるのに使う。
 * renderExtra は、質問の項目の下に足すもの（公開ページでは、質問の要約）。
 */
export function QuestionNoticeDayList<T extends QuestionNoticeItem>({
  days,
  headingLevel = 2,
  speakerNote,
  renderExtra,
  linkMembers = true,
}: {
  days: QuestionNoticeDay<T>[];
  /** 日の見出しの階層（その下の種類の見出しは1つ下）。 */
  headingLevel?: 2 | 3;
  speakerNote?: (item: T) => ReactNode;
  renderExtra?: (item: T) => ReactNode;
  /** 議員の名前を、議員のページへのリンクにするか（管理画面ではしない）。 */
  linkMembers?: boolean;
}) {
  const DayHeading = headingLevel === 2 ? "h2" : "h3";
  const KindHeading = headingLevel === 2 ? "h3" : "h4";
  return (
    <div className="space-y-8">
      {days.map((day) => (
        <section
          key={day.date}
          id={questionDayAnchor(day.date)}
          aria-labelledby={`${questionDayAnchor(day.date)}-heading`}
          className="scroll-mt-4 space-y-4"
        >
          <DayHeading
            id={`${questionDayAnchor(day.date)}-heading`}
            className="border-b-2 border-primary pb-1 text-lg font-bold"
          >
            {formatMonthDayWithWeekday(day.date)}
          </DayHeading>
          {day.groups.map((group) => (
            <div key={group.kind} className="space-y-2">
              <KindHeading className="font-bold text-ink-muted">
                {QUESTION_KIND_LABELS[group.kind]}
              </KindHeading>
              <ol className="divide-y divide-line">
                {group.items.map((item) => (
                  <li
                    key={`${item.kind}-${item.speakingOrder}`}
                    className="grid grid-cols-[2.5rem_1fr] gap-x-3 py-3"
                  >
                    <span className="text-right font-bold text-ink-muted">
                      {item.speakingOrder}
                      <span className="sr-only">番目</span>
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        {linkMembers && item.memberSlug ? (
                          <Link
                            href={memberHref(item.memberSlug)}
                            className="font-bold text-primary underline underline-offset-4"
                          >
                            {item.speakerName}
                          </Link>
                        ) : (
                          <span className="font-bold">{item.speakerName}</span>
                        )}
                        <span className="text-sm text-ink-muted">
                          {item.speakerKana}
                        </span>
                        {item.factionLabel && (
                          <span className="text-sm text-ink-muted">
                            （{item.factionLabel}）
                          </span>
                        )}
                        {speakerNote?.(item)}
                      </p>
                      {item.topics.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-5 text-sm leading-relaxed">
                          {item.topics.map((topic, index) => (
                            // 同じ見出しが2度出ることがあるので、順番も鍵にする。
                            <li key={`${index}-${topic}`}>{topic}</li>
                          ))}
                        </ul>
                      )}
                      {renderExtra?.(item)}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
