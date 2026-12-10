import type { createDb } from "void/db";

/**
 * アプリの DB（D1）に対する Drizzle のクライアント。
 * repository の関数は、これを第1引数で受け取る。
 * 画面・API・Workflow からは `void/db` の `db` を、テストからは
 * `createTestDb()` の結果を渡す。
 */
export type Database = ReturnType<typeof createDb>;
