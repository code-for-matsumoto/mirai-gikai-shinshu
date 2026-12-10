import { type AnyColumn, type SQL, sql } from "void/db";

/**
 * CHECK 制約の式を組み立てる道具。D1（SQLite）には enum がないので、
 * 取りうる値は CHECK 制約で縛る。値の一覧は src/features/ の shared/types に置き、
 * TypeScript の型と同じ配列から作る。
 * db/schema.ts からは export しない（テーブルの定義ではないため）。
 */

/** 文字列を SQL の文字列リテラルにする。CHECK 制約の式はパラメータを使えないため。 */
export function literal(value: string): SQL {
  return sql.raw(`'${value.replaceAll("'", "''")}'`);
}

/** 列の値が、一覧のどれかであること。NULL は通す（NOT NULL は列の定義で縛る）。 */
export function isOneOf(column: AnyColumn, values: readonly string[]): SQL {
  return sql`${column} in (${sql.join(values.map(literal), sql`, `)})`;
}

/**
 * 列の値が、`YYYY-MM-DD` の形の、暦にある日付であること。NULL は通す。
 * SQLite の date() は、読めない文字列には NULL を返し、2月30日のような日付は
 * 繰り上げて返すので、元の値と一致するかで確かめる。
 */
export function isIsoDateOrNull(column: AnyColumn): SQL {
  return sql`${column} is null or date(${column}) is ${column}`;
}
