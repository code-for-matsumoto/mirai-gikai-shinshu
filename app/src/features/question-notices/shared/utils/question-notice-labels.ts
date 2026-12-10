import type {
  QuestionKind,
  QuestionNoticeSnapshotStatus,
  SpeakerLinkStatus,
} from "../types/question-notice-values.ts";

/** 質問の種類の表示名。 */
export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  representative: "代表質問",
  general: "一般質問",
};

/** 発言通告の版の状態の表示名（管理画面）。 */
export const QUESTION_NOTICE_SNAPSHOT_STATUS_LABELS: Record<
  QuestionNoticeSnapshotStatus,
  string
> = {
  draft: "下書き",
  published: "公開中",
  superseded: "公開を終えた（新しい版に交代）",
  withdrawn: "非公開に戻した",
  discarded: "公開しない",
};

/** 議員の結びつけの表示名（管理画面）。 */
export const SPEAKER_LINK_LABELS: Record<SpeakerLinkStatus, string> = {
  roster: "名簿と一致",
  manual: "管理者が議員を選んだ",
  unlinked: "議員のページに結びつけない",
  pending: "確認待ち",
};
