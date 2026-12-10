import { smokeChecks } from "@schema";
import { desc } from "void/db";
import type { Database } from "#src/lib/database.ts";

export type SmokeCheck = typeof smokeChecks.$inferSelect;
export type SmokeCheckSource = SmokeCheck["source"];

const RECENT_LIMIT = 20;

export async function findRecentSmokeChecks(
  db: Database
): Promise<SmokeCheck[]> {
  return db
    .select()
    .from(smokeChecks)
    .orderBy(desc(smokeChecks.id))
    .limit(RECENT_LIMIT);
}

export async function createSmokeCheck(
  db: Database,
  input: { source: SmokeCheckSource; note: string }
): Promise<void> {
  await db.insert(smokeChecks).values(input);
}
