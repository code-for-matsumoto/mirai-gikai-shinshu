/*
 * 議案についての AI チャット（#36）の決まり。値は、運営者があとで決め直す
 * （AGENTS.md の「AI チャット」）。数を変えるときは、プライバシーポリシー
 * （site-policies/shared/data/privacy-policy.ts）と、画面の注意書きも確かめる
 * （どちらも、ここの定数から出している）。
 */

// --- 送る文の大きさ ---

/** 1つの質問の長さの上限（文字）。 */
export const MAX_CHAT_QUESTION_LENGTH = 500;

/**
 * いまの質問の前に送る、これまでのやりとりの数（質問と答えの組）の上限。
 * 会話の履歴はブラウザのメモリにだけ持ち、質問のたびに、直近のものだけを送る。
 */
export const MAX_CHAT_HISTORY_EXCHANGES = 3;

/** 履歴の1つの答えの長さの上限（文字）。長い答えは、ブラウザが頭から切って送る。 */
export const MAX_CHAT_HISTORY_ANSWER_LENGTH = 1500;

/** 送る文（履歴といまの質問）の長さの合計の上限（文字）。 */
export const MAX_CHAT_TOTAL_LENGTH = 6000;

/** 送られてくる本文（JSON）の大きさの上限（バイト）。文の上限に、余裕を足したもの。 */
export const MAX_CHAT_REQUEST_BYTES = 32 * 1024;

/** ページのパスの長さの上限（文字）。 */
export const MAX_CHAT_PAGE_PATH_LENGTH = 300;

// --- 答えの長さ ---

/** 答えの長さの目安（文字）。プロンプトで伝える。 */
export const CHAT_ANSWER_TARGET_LENGTH = 250;

/**
 * 答えの出力の上限（トークン）。目安の長さの答えが収まり、長くなりすぎたときに止まる長さ。
 * 上限で止まったときは、画面に「途中で切れた」と出す。
 */
export const CHAT_MAX_OUTPUT_TOKENS = 800;

// --- 回数と費用の上限 ---

/** 匿名のセッションごとの、1時間の質問の回数の上限。 */
export const CHAT_SESSION_HOURLY_LIMIT = 10;

/** 匿名のセッションごとの、24時間の質問の回数の上限。 */
export const CHAT_SESSION_DAILY_LIMIT = 30;

/** サイト全体の、1分の質問の回数の上限（短い時間にまとめて送られたとき）。 */
export const CHAT_SITE_PER_MINUTE_LIMIT = 20;

/** サイト全体の、1日（日本時間）の質問の回数の上限。 */
export const CHAT_SITE_DAILY_REQUEST_LIMIT = 1000;

/**
 * サイト全体の、1日（日本時間）の費用の目安の上限（100万分の1ドル。$20）。
 * ウェブ検索を足したときに、$1 から $20 に上げた（2026-12-12 に運営者が決めた）。
 */
export const CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD = 20_000_000;

// --- ウェブ検索 ---

/**
 * 1回の答えで、ウェブを検索してよい回数の上限（Anthropic のウェブ検索の max_uses）。
 * 検索は1回ごとに料金がかかり、結果は入力のトークンにもなる。
 */
export const CHAT_WEB_SEARCH_MAX_USES = 3;

/**
 * ウェブ検索の1回あたりの料金（100万分の1ドル）。Anthropic の料金表で、1,000回で $10
 * （2026-12-12 に確かめた。https://docs.claude.com/en/docs/about-claude/pricing）。
 * 検索の結果を読んだ分は、ふつうの入力のトークンとして usage に入る。
 */
export const CHAT_WEB_SEARCH_COST_MICRO_USD = 10_000;

/**
 * 費用の分からない質問（答えを作っている途中・止めた・失敗した）を、1日の費用の上限で
 * 数えるときの、1回あたりの見込み（100万分の1ドル）。ウェブ検索を上限の回数まで使い、
 * 検索の結果と材料・履歴がいちばん長く、答えが出力の上限まで出たときの額より、
 * 少し大きくしてある。
 */
export const CHAT_UNKNOWN_COST_MICRO_USD = 150_000;

// --- 匿名のセッション ---

/**
 * 回数を数えるための Cookie の名前。値は推測できない乱数（32バイト）で、
 * POST /api/chat の応答でだけ発行する（公開ページでは発行しない）。
 * Path を /api/chat に絞るので、ほかのページへのリクエストには付かない。
 */
export const CHAT_SESSION_COOKIE_NAME = "chat_session";

/** Cookie の持ち時間（秒）。1日。 */
export const CHAT_SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

/** Cookie を送る先（POST /api/chat）。 */
export const CHAT_ENDPOINT = "/api/chat";

// --- 記録を持つ期間 ---

/**
 * 会話（質問と答えの本文）と、使った量の記録を残す日数（2026-12-11 に運営者が決めた）。
 * 誤りの報告の「対応済みから90日」と同じ長さ。取り込みの Workflow の最後に、これより
 * 古い行を消す。プライバシーポリシーと、チャットの欄の注意書きは、この定数から出す。
 */
export const CHAT_RETENTION_DAYS = 90;

/**
 * 記録の行に残した、セッションの値のハッシュを消すまでの時間（時間）。
 * 回数の上限（24時間）を数え終えたら要らないので、取り込みの Workflow の最後に消す。
 */
export const CHAT_SESSION_HASH_RETENTION_HOURS = 24;

/** 1回の片づけで、ハッシュを消す・記録を消す行の、それぞれの上限。 */
export const CHAT_PRUNE_LIMIT = 2000;

/**
 * 保存する答えの長さの上限（文字）。出力の上限（CHAT_MAX_OUTPUT_TOKENS）の答えが
 * 収まる長さ。超えた分は保存しない（画面には届いたとおりに出す）。
 */
export const MAX_CHAT_STORED_ANSWER_LENGTH = 4000;

/**
 * 回数・費用の上限で断った質問を残す、1日（日本時間）の件数の上限。超えた分は残さない
 * （大量に送られたときに、DB が増え続けないように）。
 */
export const CHAT_REFUSED_RECORD_DAILY_LIMIT = 1000;

/** 会話のまとまりの鍵（ブラウザが会話ごとに作る乱数。UUID v4）の形。 */
export const CHAT_CONVERSATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
