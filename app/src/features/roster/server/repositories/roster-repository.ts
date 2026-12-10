import {
  rosterCommitteeMembers,
  rosterCommittees,
  rosterDistricts,
  rosterFactions,
  rosterMembers,
  rosterSnapshots,
} from "@schema";
import { and, asc, desc, eq, inArray, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type {
  RosterContent,
  RosterSources,
} from "../../shared/types/roster-content.ts";
import type { RosterSnapshotStatus } from "../../shared/types/roster-values.ts";
import { toRosterContent } from "../../shared/utils/roster-rows.ts";

export type RosterSnapshot = typeof rosterSnapshots.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * D1 の1つのクエリに渡せる値は100個まで。行を分けて入れる。
 * 議員1人の挿入は13個の値を使うので、7人ずつにする。
 */
const MAX_VALUES_PER_STATEMENT = 99;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function insertInChunks<T extends Record<string, unknown>, R>(
  rows: T[],
  insert: (rows: T[]) => Promise<R[]>
): Promise<R[]> {
  if (rows.length === 0) {
    return [];
  }
  const size = Math.max(
    1,
    Math.floor(MAX_VALUES_PER_STATEMENT / Object.keys(rows[0]).length)
  );
  const results: R[] = [];
  for (const part of chunk(rows, size)) {
    results.push(...(await insert(part)));
  }
  return results;
}

/** 版の一覧（新しい順）。取り込みで、同じ内容の版があるかを確かめるのに使う。 */
export async function findRosterSnapshots(
  db: Database,
  limit = 100
): Promise<RosterSnapshot[]> {
  return db
    .select()
    .from(rosterSnapshots)
    .orderBy(desc(rosterSnapshots.createdAt), desc(rosterSnapshots.id))
    .limit(limit);
}

/** いま公開ページに出している版（いちばん新しく公開したもの）。 */
export async function findCurrentPublishedRosterSnapshot(
  db: Database
): Promise<RosterSnapshot | null> {
  const [snapshot] = await db
    .select()
    .from(rosterSnapshots)
    .where(eq(rosterSnapshots.status, "published"))
    .orderBy(desc(rosterSnapshots.publishedAt), desc(rosterSnapshots.id))
    .limit(1);
  return snapshot ?? null;
}

/** 下書きの版（あれば1つ）。 */
export async function findDraftRosterSnapshot(
  db: Database
): Promise<RosterSnapshot | null> {
  const [snapshot] = await db
    .select()
    .from(rosterSnapshots)
    .where(eq(rosterSnapshots.status, "draft"))
    .limit(1);
  return snapshot ?? null;
}

export async function findRosterSnapshotById(
  db: Database,
  id: number
): Promise<RosterSnapshot | null> {
  const [snapshot] = await db
    .select()
    .from(rosterSnapshots)
    .where(eq(rosterSnapshots.id, id))
    .limit(1);
  return snapshot ?? null;
}

/** 版の中身を読む。 */
export async function loadRosterContent(
  db: Database,
  snapshot: Pick<
    RosterSnapshot,
    "id" | "factionAsOf" | "termStartOn" | "termEndOn"
  >
): Promise<RosterContent> {
  const [districts, factions, members, committees] = await Promise.all([
    db
      .select()
      .from(rosterDistricts)
      .where(eq(rosterDistricts.snapshotId, snapshot.id))
      .orderBy(asc(rosterDistricts.sortOrder)),
    db
      .select()
      .from(rosterFactions)
      .where(eq(rosterFactions.snapshotId, snapshot.id))
      .orderBy(asc(rosterFactions.sortOrder)),
    db
      .select()
      .from(rosterMembers)
      .where(eq(rosterMembers.snapshotId, snapshot.id))
      .orderBy(asc(rosterMembers.sortOrder)),
    db
      .select()
      .from(rosterCommittees)
      .where(eq(rosterCommittees.snapshotId, snapshot.id))
      .orderBy(asc(rosterCommittees.sortOrder)),
  ]);
  const seats =
    committees.length === 0
      ? []
      : await db
          .select()
          .from(rosterCommitteeMembers)
          .where(
            inArray(
              rosterCommitteeMembers.committeeId,
              committees.map((committee) => committee.id)
            )
          )
          .orderBy(asc(rosterCommitteeMembers.sortOrder));
  return toRosterContent({
    snapshot,
    districts,
    factions,
    members,
    committees,
    seats,
  });
}

/** これまでの版に出た議員の、見分ける鍵と slug（同じ人に同じ slug を使うため）。 */
export async function findKnownMemberSlugs(
  db: Database
): Promise<{ identityKey: string; slug: string }[]> {
  return db
    .selectDistinct({
      identityKey: rosterMembers.identityKey,
      slug: rosterMembers.slug,
    })
    .from(rosterMembers)
    .orderBy(asc(rosterMembers.slug));
}

/**
 * 下書きの版を作る。下書きは同時に1つまでなので、前の下書きは先に消しておく。
 * 行の挿入が途中で失敗したら、作りかけの版を消す。
 */
export async function createDraftRosterSnapshot(
  db: Database,
  input: {
    content: RosterContent;
    sources: RosterSources;
    warnings: string[];
    contentHash: string;
  }
): Promise<RosterSnapshot> {
  const { content, sources } = input;
  const [snapshot] = await db
    .insert(rosterSnapshots)
    .values({
      status: "draft",
      contentHash: input.contentHash,
      factionAsOf: content.factionAsOf,
      termStartOn: content.termStartOn,
      termEndOn: content.termEndOn,
      warnings: input.warnings,
      ...sources,
    })
    .returning();
  try {
    const districts = await insertInChunks(
      content.districts.map((district, index) => ({
        snapshotId: snapshot.id,
        slug: district.slug,
        name: district.name,
        seats: district.seats,
        sortOrder: index,
      })),
      (rows) =>
        db
          .insert(rosterDistricts)
          .values(rows)
          .returning({ id: rosterDistricts.id, slug: rosterDistricts.slug })
    );
    const factions = await insertInChunks(
      content.factions.map((faction, index) => ({
        snapshotId: snapshot.id,
        name: faction.name,
        shortName: faction.shortName,
        kind: faction.kind,
        listedCount: faction.listedCount,
        sortOrder: index,
      })),
      (rows) =>
        db
          .insert(rosterFactions)
          .values(rows)
          .returning({ id: rosterFactions.id, name: rosterFactions.name })
    );
    const districtIds = new Map(districts.map((row) => [row.slug, row.id]));
    const factionIds = new Map(factions.map((row) => [row.name, row.id]));
    const members = await insertInChunks(
      content.members.map((member, index) => {
        const districtId = districtIds.get(member.districtSlug);
        if (districtId === undefined) {
          throw new Error(`選挙区「${member.districtSlug}」が版にない`);
        }
        return {
          snapshotId: snapshot.id,
          identityKey: member.identityKey,
          slug: member.slug,
          familyName: member.familyName,
          givenName: member.givenName,
          familyNameKana: member.familyNameKana,
          givenNameKana: member.givenNameKana,
          districtId,
          factionId: member.factionName
            ? (factionIds.get(member.factionName) ?? null)
            : null,
          factionRole: member.factionRole,
          profileUrl: member.profileUrl,
          sortOrder: index,
        };
      }),
      (rows) =>
        db.insert(rosterMembers).values(rows).returning({
          id: rosterMembers.id,
          identityKey: rosterMembers.identityKey,
        })
    );
    const committees = await insertInChunks(
      content.committees.map((committee, index) => ({
        snapshotId: snapshot.id,
        name: committee.name,
        kind: committee.kind,
        seats: committee.seats,
        vacancies: committee.vacancies,
        sortOrder: index,
      })),
      (rows) =>
        db
          .insert(rosterCommittees)
          .values(rows)
          .returning({ id: rosterCommittees.id, name: rosterCommittees.name })
    );
    const memberIds = new Map(members.map((row) => [row.identityKey, row.id]));
    const committeeIds = new Map(committees.map((row) => [row.name, row.id]));
    await insertInChunks(
      content.committees.flatMap((committee) =>
        committee.members.map((seat, index) => {
          const memberId = memberIds.get(seat.identityKey);
          if (memberId === undefined) {
            throw new Error(`委員会「${committee.name}」の委員が版にない`);
          }
          return {
            committeeId: committeeIds.get(committee.name) as number,
            memberId,
            role: seat.role,
            sortOrder: index,
          };
        })
      ),
      (rows) =>
        db
          .insert(rosterCommitteeMembers)
          .values(rows)
          .returning({ id: rosterCommitteeMembers.id })
    );
  } catch (error) {
    await deleteRosterSnapshot(db, snapshot.id);
    throw error;
  }
  return snapshot;
}

/** 版を消す（会派・選挙区・議員・委員会の行も消える）。下書きを作り直すときに使う。 */
export async function deleteRosterSnapshot(
  db: Database,
  id: number
): Promise<void> {
  await db.delete(rosterSnapshots).where(eq(rosterSnapshots.id, id));
}

/** 県議会サイトの名簿が、この版と同じだと確かめた日時を記録する（中身は変えない）。 */
export async function touchRosterSnapshot(
  db: Database,
  id: number
): Promise<void> {
  await db
    .update(rosterSnapshots)
    .set({ lastConfirmedAt: NOW })
    .where(eq(rosterSnapshots.id, id));
}

/**
 * 下書きの版の状態を変える（公開する・公開しない）。下書きでなければ何もせず false。
 */
export async function resolveDraftRosterSnapshot(
  db: Database,
  id: number,
  status: Exclude<RosterSnapshotStatus, "draft">
): Promise<boolean> {
  const updated = await db
    .update(rosterSnapshots)
    .set(
      status === "published"
        ? { status, publishedAt: NOW }
        : { status, discardedAt: NOW }
    )
    .where(and(eq(rosterSnapshots.id, id), eq(rosterSnapshots.status, "draft")))
    .returning({ id: rosterSnapshots.id });
  return updated.length > 0;
}

/**
 * 公開した版での、その議員の会派の所属（時点の古い順）。議員のページの「会派の所属の移り変わり」に使う。
 */
export async function findPublishedFactionHistory(
  db: Database,
  slug: string
): Promise<
  {
    snapshotId: number;
    factionAsOf: string;
    factionName: string | null;
    factionRole: string | null;
  }[]
> {
  return db
    .select({
      snapshotId: rosterSnapshots.id,
      factionAsOf: rosterSnapshots.factionAsOf,
      factionName: rosterFactions.name,
      factionRole: rosterMembers.factionRole,
    })
    .from(rosterMembers)
    .innerJoin(
      rosterSnapshots,
      eq(rosterMembers.snapshotId, rosterSnapshots.id)
    )
    .leftJoin(rosterFactions, eq(rosterMembers.factionId, rosterFactions.id))
    .where(
      and(eq(rosterMembers.slug, slug), eq(rosterSnapshots.status, "published"))
    )
    .orderBy(
      asc(rosterSnapshots.factionAsOf),
      asc(rosterSnapshots.publishedAt)
    );
}
