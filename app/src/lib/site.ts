export const SITE_NAME = "みらい議会＠長野県";

export const SITE_DESCRIPTION =
  "長野県議会の議案や審議の内容を、暮らしの視点でわかりやすく伝えるサイトです。";

/** 運営主体。フッターと「このサイトについて」に表示する。 */
export const OPERATOR_NAME = "Code for Matsumoto";

export const REPOSITORY_URL =
  "https://github.com/code-for-matsumoto/mirai-gikai-shinshu";

/** 誤りの指摘や提案を受け付ける先（GitHub の Issue）。 */
export const ISSUES_URL = `${REPOSITORY_URL}/issues` as const;

/** 脆弱性の報告の手順（SECURITY.md）。 */
export const SECURITY_POLICY_URL = `${REPOSITORY_URL}/security/policy` as const;

export const UPSTREAM_REPOSITORY_URL =
  "https://github.com/team-mirai/mirai-gikai";

/** fork 元のサービス（国会版の「みらい議会」）。 */
export const UPSTREAM_SITE_URL = "https://gikai.team-mir.ai/";

/** 長野県議会の公式サイト。正式な内容を確かめる先として案内する。 */
export const NAGANO_ASSEMBLY_URL =
  "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";

/** ロゴのマーク。色を変えるときは globals.css の primary と合わせる。 */
export const LOGO_MARK_PATH = "/logo-mark.svg";
