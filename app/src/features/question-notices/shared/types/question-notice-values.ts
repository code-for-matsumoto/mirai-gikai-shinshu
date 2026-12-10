/**
 * 発言通告（一般質問・代表質問で、だれが何を質問するか）の列が取りうる値。
 * DB の CHECK 制約（db/schema/question-notices.ts）と TypeScript の型の両方を、
 * この配列から作る。表示名は question-notice-labels.ts。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 */

/**
 * 質問の種類。県議会のページの「発言通告者（代表質問・質疑）」「発言通告者（一般質問・質疑）」の
 * 見出しで分かれる。発言順位は、種類ごとに1から振られる。
 * - representative: 代表質問（会派を代表して、知事の議案説明などについて質問する）
 * - general: 一般質問（議員が、県政の全般について質問する）
 */
export const QUESTION_KINDS = ["representative", "general"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/**
 * 発言通告の版の状態。会期ごとに、取り込みが県議会のページの内容から版を作る。
 * - draft: 下書き。管理者が確かめるまで公開ページに出ない（会期ごとに1つまで）
 * - published: 公開している版（会期ごとに1つまで）
 * - superseded: 公開していたが、同じ会期の新しい版を公開したので外れた版
 * - withdrawn: 公開していたが、管理者が非公開に戻した版
 * - discarded: 管理者が「公開しない」とした下書き。同じ内容の版は、次の取り込みで作らない
 * 公開した版は書き換えない。県議会のページが変わったら、取り込みが新しい下書きを作る。
 */
export const QUESTION_NOTICE_SNAPSHOT_STATUSES = [
  "draft",
  "published",
  "superseded",
  "withdrawn",
  "discarded",
] as const;
export type QuestionNoticeSnapshotStatus =
  (typeof QUESTION_NOTICE_SNAPSHOT_STATUSES)[number];

/**
 * 発言者（県議会のページの氏名とふりがな）を、名簿の議員にどう結びつけたか。
 * - roster: いま公開している名簿に、同じ氏名とふりがなの議員がいた（取り込みが結びつけた）
 * - manual: 名簿にない表記だったので、管理者が議員を選んだ
 * - unlinked: 名簿にない表記で、管理者が「議員のページに結びつけない」とした（氏名だけを出す）
 * - pending: 名簿にない表記で、まだ管理者が確かめていない（確認待ち。公開できない）
 */
export const SPEAKER_LINK_STATUSES = [
  "roster",
  "manual",
  "unlinked",
  "pending",
] as const;
export type SpeakerLinkStatus = (typeof SPEAKER_LINK_STATUSES)[number];
