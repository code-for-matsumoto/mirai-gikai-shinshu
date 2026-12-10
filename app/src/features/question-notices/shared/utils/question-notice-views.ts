import {
  QUESTION_KINDS,
  type QuestionKind,
} from "../types/question-notice-values.ts";
import { QUESTION_KIND_LABELS } from "./question-notice-labels.ts";

/*
 * 発言通告を、画面に出す形にする（公開ページの日ごとの一覧・管理画面の違い）。
 */

/** 画面に出す、1人の発言者の通告。 */
export type QuestionNoticeItem = {
  kind: QuestionKind;
  speakingOn: string;
  speakingOrder: number;
  speakerName: string;
  speakerKana: string;
  factionLabel: string | null;
  /** 議員のページの slug。結びつけていないか、いまの名簿にいなければ null（リンクにしない）。 */
  memberSlug: string | null;
  topics: string[];
};

export type QuestionNoticeKindGroup<T extends QuestionNoticeItem> = {
  kind: QuestionKind;
  items: T[];
};

export type QuestionNoticeDay<T extends QuestionNoticeItem> = {
  /** 質問する日（`YYYY-MM-DD`）。 */
  date: string;
  /** その日の種類ごとのまとまり（代表質問 → 一般質問）。 */
  groups: QuestionNoticeKindGroup<T>[];
};

/** 日ごと（古い日から）・種類ごと（代表質問が先）に分け、発言順位の順に並べる。 */
export function groupQuestionNoticesByDay<T extends QuestionNoticeItem>(
  notices: T[]
): QuestionNoticeDay<T>[] {
  const dates = [...new Set(notices.map((notice) => notice.speakingOn))].sort();
  return dates.map((date) => ({
    date,
    groups: QUESTION_KINDS.map((kind) => ({
      kind,
      items: notices
        .filter((notice) => notice.speakingOn === date && notice.kind === kind)
        .sort((a, b) => a.speakingOrder - b.speakingOrder),
    })).filter((group) => group.items.length > 0),
  }));
}

/** 日の見出しの id（`/sessions/2026-11-regular/questions#day-2026-12-01`）。 */
export function questionDayAnchor(date: string): string {
  return `day-${date}`;
}

type DiffSource = Pick<
  QuestionNoticeItem,
  "kind" | "speakingOn" | "speakingOrder" | "speakerName" | "topics"
> & { speakerKey: string };

function describeSpeaker(notice: DiffSource): string {
  const [, month, day] = notice.speakingOn.split("-").map(Number);
  return `${QUESTION_KIND_LABELS[notice.kind]} ${month}月${day}日 ${notice.speakingOrder}番 ${notice.speakerName}`;
}

/**
 * 公開している版と下書きの違いを、管理者が読む文にする（追加・削除・日や順位の変更・項目の変更）。
 * 発言者は、種類と氏名の鍵で見分ける。違いがなければ空の配列。
 */
export function diffQuestionNotices(
  published: DiffSource[],
  draft: DiffSource[]
): string[] {
  const keyOf = (notice: DiffSource) => `${notice.kind}:${notice.speakerKey}`;
  const before = new Map(published.map((notice) => [keyOf(notice), notice]));
  const after = new Map(draft.map((notice) => [keyOf(notice), notice]));
  const lines: string[] = [];
  for (const [key, notice] of after) {
    const old = before.get(key);
    if (!old) {
      lines.push(`追加: ${describeSpeaker(notice)}`);
      continue;
    }
    if (
      old.speakingOn !== notice.speakingOn ||
      old.speakingOrder !== notice.speakingOrder
    ) {
      lines.push(
        `日・順位の変更: ${describeSpeaker(old)} → ${describeSpeaker(notice)}`
      );
    }
    const added = notice.topics.filter((topic) => !old.topics.includes(topic));
    const removed = old.topics.filter(
      (topic) => !notice.topics.includes(topic)
    );
    if (added.length > 0 || removed.length > 0) {
      const parts = [
        ...added.map((topic) => `＋「${topic}」`),
        ...removed.map((topic) => `−「${topic}」`),
      ];
      lines.push(
        `質問の項目の変更: ${describeSpeaker(notice)}（${parts.join("、")}）`
      );
    } else if (old.topics.join("\n") !== notice.topics.join("\n")) {
      lines.push(`質問の項目の並びの変更: ${describeSpeaker(notice)}`);
    }
  }
  for (const [key, notice] of before) {
    if (!after.has(key)) {
      lines.push(`削除: ${describeSpeaker(notice)}`);
    }
  }
  return lines;
}
