// Void は db/schema.ts をスキーマの入口として読む（`@schema` もここを指す）。
// テーブルの定義は db/schema/ に機能ごとのファイルで置き、ここから再エクスポートする。
export * from "./schema/smoke-checks.ts";
