/*
 * AI インタビュー（#88）の決まり。値は、運営者があとで決め直す（AGENTS.md の
 * 「AI インタビュー」）。上限の決め方は AI チャット（bill-chat/shared/utils/chat-settings.ts）に
 * 合わせた。数を変えるときは、プライバシーポリシー（site-policies/shared/data/privacy-policy.ts）と、
 * 画面の注意書きも確かめる（どちらも、ここの定数から出している）。
 */

// --- 管理者が決めること ---

/** 「聞きたいこと」の長さの上限（文字）。 */
export const MAX_INTERVIEW_GOAL_LENGTH = 1000;

/** 質問の柱の数（開くときは、この範囲に入っていること。2026-12-11 に運営者が決めた）。 */
export const MIN_INTERVIEW_PILLARS = 3;
export const MAX_INTERVIEW_PILLARS = 5;

/** 質問の柱の1つの長さの上限（文字）。 */
export const MAX_INTERVIEW_PILLAR_LENGTH = 120;

// --- 対話 ---

/**
 * AI がたずねる質問の数（2026-12-11 に運営者が決めた。5〜8問で終える）。
 * 最低の数までは、AI が終えようとしても次の質問を書かせる。最大の数の答えが
 * そろったら、AI を呼ばずに要約に進む。
 */
export const MIN_INTERVIEW_QUESTIONS = 5;
export const MAX_INTERVIEW_QUESTIONS = 8;

/** AI の質問の長さの上限（文字）。プロンプトでは80字までと伝え、ここは余裕を持たせる。 */
export const MAX_INTERVIEW_QUESTION_LENGTH = 300;

/** 参加者の1つの答えの長さの上限（文字）。 */
export const MAX_INTERVIEW_ANSWER_LENGTH = 800;

/** AI の要約の長さの上限（文字）。プロンプトでは400字までと伝える。 */
export const MAX_INTERVIEW_SUMMARY_LENGTH = 1000;

/** 送られてくる本文（JSON）の大きさの上限（バイト）。文の上限に、余裕を足したもの。 */
export const MAX_INTERVIEW_REQUEST_BYTES = 64 * 1024;

/** ページのパスの長さの上限（文字）。 */
export const MAX_INTERVIEW_PAGE_PATH_LENGTH = 300;

// --- 出力の上限（トークン） ---

export const INTERVIEW_QUESTION_MAX_OUTPUT_TOKENS = 600;
export const INTERVIEW_SUMMARY_MAX_OUTPUT_TOKENS = 1500;
export const INTERVIEW_MODERATION_MAX_OUTPUT_TOKENS = 300;
export const INTERVIEW_PILLAR_MAX_OUTPUT_TOKENS = 4000;

// --- 回数と費用の上限 ---

/** 匿名のセッションごとの、1時間の AI の呼び出し（質問と要約）の回数の上限。インタビュー3回ほど。 */
export const INTERVIEW_SESSION_HOURLY_LIMIT = 30;

/** 匿名のセッションごとの、24時間の AI の呼び出し（質問と要約）の回数の上限。 */
export const INTERVIEW_SESSION_DAILY_LIMIT = 60;

/** 匿名のセッションごとの、24時間の「送る」の回数の上限。 */
export const INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT = 5;

/** サイト全体の、1分の AI の呼び出し（質問と要約）の回数の上限。 */
export const INTERVIEW_SITE_PER_MINUTE_LIMIT = 30;

/** サイト全体の、1日（日本時間）の AI の呼び出し（質問と要約）の回数の上限。 */
export const INTERVIEW_SITE_DAILY_REQUEST_LIMIT = 2000;

/** サイト全体の、1日（日本時間）の「送る」の回数の上限。 */
export const INTERVIEW_SITE_DAILY_SUBMIT_LIMIT = 300;

/**
 * サイト全体の、1日（日本時間）の費用の目安の上限（100万分の1ドル。$1）。
 * 2026-12-11 に運営者が「1日の費用の上限を設ける」と決めた。額は AI チャットと同じにした
 * （チャットとは別に数える）。数えるのは、インタビューのすべての呼び出し（質問・要約・
 * 確認・柱の案）の費用の目安。
 */
export const INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD = 1_000_000;

/**
 * 費用の分からない呼び出し（途中で止まった・失敗した）を、1日の費用の上限で数えるときの、
 * 1回あたりの見込み（100万分の1ドル）。INTERVIEW_MODEL で、材料と対話がいちばん長く、
 * 出力が上限まで出たときの額より、少し大きくしてある。
 */
export const INTERVIEW_UNKNOWN_COST_MICRO_USD = 3000;

// --- 匿名のセッション ---

/**
 * 回数を数えるための Cookie の名前。値は推測できない乱数（32バイト）で、
 * /api/interview/ の応答でだけ発行する（公開ページでは発行しない）。
 * Path を /api/interview に絞るので、ほかのページへのリクエストには付かない。
 */
export const INTERVIEW_SESSION_COOKIE_NAME = "interview_session";

/** Cookie の持ち時間（秒）。1日。 */
export const INTERVIEW_SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

/** Cookie を送る先（/api/interview/ の下）。 */
export const INTERVIEW_API_PATH = "/api/interview";
export const INTERVIEW_NEXT_ENDPOINT = "/api/interview/next";
export const INTERVIEW_SUMMARY_ENDPOINT = "/api/interview/summary";
export const INTERVIEW_SUBMIT_ENDPOINT = "/api/interview/submit";

// --- 記録を持つ期間 ---

/**
 * 使った量の記録（interview_requests。本文は持たない）を残す日数。AI チャットと同じ長さ。
 * 回答（interview_responses）は、期間を決めずに保存する（2026-12-11 に運営者が決めた）。
 */
export const INTERVIEW_REQUEST_RETENTION_DAYS = 90;

/** 使った量の記録に残した、セッションの値のハッシュを消すまでの時間（時間）。 */
export const INTERVIEW_SESSION_HASH_RETENTION_HOURS = 24;

/** 1回の片づけで、ハッシュを消す・記録を消す行の、それぞれの上限。 */
export const INTERVIEW_PRUNE_LIMIT = 2000;

/**
 * 「送る」のあとの AI の確認が「まだ」のまま、この時間（分）より長くたったものは、
 * 止まったとみなす（管理画面に「やり直す」を出す。やり直しはいつでもできる）。
 */
export const INTERVIEW_AI_CHECK_STALE_MINUTES = 10;

/** 管理画面の回答の一覧の、1ページの件数。 */
export const INTERVIEW_RESPONSES_PAGE_SIZE = 50;
