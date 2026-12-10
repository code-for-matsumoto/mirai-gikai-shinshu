import { smokeChecks } from "@schema";
import { db, desc } from "void/db";

export type SmokeCheck = typeof smokeChecks.$inferSelect;
export type SmokeCheckSource = SmokeCheck["source"];

const RECENT_LIMIT = 20;

export async function findRecentSmokeChecks(): Promise<SmokeCheck[]> {
  return db
    .select()
    .from(smokeChecks)
    .orderBy(desc(smokeChecks.id))
    .limit(RECENT_LIMIT);
}

export async function createSmokeCheck(input: {
  source: SmokeCheckSource;
  note: string;
}): Promise<void> {
  await db.insert(smokeChecks).values(input);
}
