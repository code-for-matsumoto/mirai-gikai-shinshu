/**
 * 会期の列が取りうる値。DB の CHECK 制約（db/schema/assembly-sessions.ts）と
 * TypeScript の型の両方を、この配列から作る。
 */

/** 会期の種別。定例会（年4回）と臨時会（随時）。 */
export const ASSEMBLY_SESSION_KINDS = ["regular", "extraordinary"] as const;
export type AssemblySessionKind = (typeof ASSEMBLY_SESSION_KINDS)[number];
