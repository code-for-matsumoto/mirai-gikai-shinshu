/**
 * 規約・方針のページ（利用規約、プライバシーポリシー、免責事項、編集方針、訂正の履歴）が
 * まだ案かどうか。true の間は、各ページの先頭に「このページは案です」と出し、
 * 文面の中の決まっていない箇所に「確認中」の印を出す。
 *
 * 運営者が文面を確かめたら、文面の tentative の印をすべて外してから false にする。
 * 印が残ったまま false にすると、テスト（policy-documents.test.ts）が失敗する。
 */
export const LEGAL_PAGES_ARE_DRAFT: boolean = false;
