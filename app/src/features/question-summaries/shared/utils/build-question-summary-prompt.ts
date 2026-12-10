import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { QUESTION_KIND_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";
import { QUESTION_SUMMARY_INSTRUCTIONS } from "../data/question-summary-prompt.ts";

/*
 * 要約を作らせるときの、呼び出しごとの本文（発言通告と会議録）を組み立てる。
 * 指示（system）は shared/data/question-summary-prompt.ts に置く。
 */

/** プロンプトに入れる発言通告の事実（DB の会期と、いま公開している発言通告から）。 */
export type QuestionSummaryNoticeInput = {
  session: { kind: AssemblySessionKind; year: number; month: number };
  kind: QuestionKind;
  speakingOn: string | null;
  speakerName: string;
  factionLabel: string | null;
  topics: string[];
};

export type QuestionSummaryPrompt = {
  /** 指示（system）。呼び出しごとに変えない。 */
  instructions: string;
  /** 発言通告と会議録。 */
  prompt: string;
};

/** 改行を LF にそろえ、前後の空白を外す。 */
export function normalizeMinutesText(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

/** 発言通告の事実を、プロンプトに入れる文にする。 */
export function formatNoticeFacts(notice: QuestionSummaryNoticeInput): string {
  const lines = [
    `会期: ${formatAssemblySessionName(notice.session)}`,
    `質問の種類: ${QUESTION_KIND_LABELS[notice.kind]}`,
  ];
  if (notice.speakingOn) {
    lines.push(`質問した日: ${formatJapaneseDate(notice.speakingOn)}`);
  }
  lines.push(
    `議員: ${notice.speakerName}${notice.factionLabel ? `（${notice.factionLabel}）` : ""}`
  );
  if (notice.topics.length === 0) {
    lines.push("発言通告の項目: （なし）");
  } else {
    lines.push("発言通告の項目:");
    notice.topics.forEach((topic, index) => {
      lines.push(`${index + 1}. ${topic}`);
    });
  }
  return lines.join("\n");
}

/** 呼び出しの本文を組み立てる。会議録は、管理者が貼ったまま入れる（改行の形だけそろえる）。 */
export function buildQuestionSummaryPrompt(
  notice: QuestionSummaryNoticeInput,
  minutesText: string
): QuestionSummaryPrompt {
  return {
    instructions: QUESTION_SUMMARY_INSTRUCTIONS,
    prompt: [
      "次の議員の質問と答弁について、項目ごとの要約の下書きを書いてください。",
      "",
      "<発言通告>",
      formatNoticeFacts(notice),
      "</発言通告>",
      "",
      "<会議録>",
      normalizeMinutesText(minutesText),
      "</会議録>",
    ].join("\n"),
  };
}
