import type { accountTable, userTable } from "@auth-schema";
import { defineSeed } from "void/seed";
import { seedLocalAdmin } from "./seed/local-admin.ts";
import { LOCAL_ADMIN } from "./seed/local-admin-account.ts";
import { seedSampleBills } from "./seed/sample-bills.ts";
import { seedSampleBudgets } from "./seed/sample-budgets.ts";
import { seedSamplePetitions } from "./seed/sample-petitions.ts";
import { seedSampleQuestionNotices } from "./seed/sample-question-notices.ts";
import { seedSampleQuestionSummaries } from "./seed/sample-question-summaries.ts";
import { seedSampleRoster } from "./seed/sample-roster.ts";
import { seedSampleExplanations } from "./seed/sample-explanations.ts";
import { seedSampleChats } from "./seed/sample-chats.ts";
import { seedSampleErrorReports } from "./seed/sample-error-reports.ts";
import { seedSampleInterviews } from "./seed/sample-interviews.ts";
import { seedSampleThemes } from "./seed/sample-themes.ts";

/**
 * ローカル開発用の初期データ。`void db seed` はローカルの DB を作り直す。
 * 管理者のメールとパスワード・2要素認証の鍵は、ローカルでしか使わない固定値
 * （db/seed/local-admin-account.ts）。
 */
export default defineSeed<{
  userTable: typeof userTable;
  accountTable: typeof accountTable;
}>(async ({ db }) => {
  // 公開ページを確かめるための会期と議案（db/seed/sample-bills.ts）。
  await seedSampleBills(db);
  // 架空の請願・陳情（db/seed/sample-petitions.ts）。会期は上の議案の初期データのもの。
  await seedSamplePetitions(db);
  // 解説と訂正の見本（db/seed/sample-explanations.ts）。
  await seedSampleExplanations(db, LOCAL_ADMIN);
  // 誤りの報告の見本（db/seed/sample-error-reports.ts）。
  await seedSampleErrorReports(db, LOCAL_ADMIN);
  // AI チャットの会話の見本（db/seed/sample-chats.ts）。
  await seedSampleChats(db);
  // AI インタビューと回答の見本（db/seed/sample-interviews.ts）。解説の見本のあとに入れる。
  await seedSampleInterviews(db, LOCAL_ADMIN);
  // テーマの付与と注目の議案の見本（db/seed/sample-themes.ts）。
  await seedSampleThemes(db);
  // 見本の当初予算（db/seed/sample-budgets.ts）。数字は架空のもの。
  await seedSampleBudgets(db);

  // 名簿の公開ページを確かめるための、架空の名簿（db/seed/sample-roster.ts）。
  await seedSampleRoster(db);
  // 架空の名簿の議員の発言通告（db/seed/sample-question-notices.ts）。名簿のあとに入れる。
  await seedSampleQuestionNotices(db);
  // 架空の発言通告の議員の、質問の要約（db/seed/sample-question-summaries.ts）。
  await seedSampleQuestionSummaries(db);

  // ローカル用の管理者。2要素認証を有効にした状態で入れる。
  await seedLocalAdmin(db);
});
