import { interviewResponses, type InterviewTurn } from "@schema";
import { and, asc, count, desc, eq, inArray, sql } from "void/db";
import { toDbTimestamp } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  InterviewAiCheckStatus,
  InterviewAiFlag,
  InterviewReviewStatus,
  InterviewStance,
} from "../../shared/types/interview-values.ts";

/*
 * AI インタビューの回答（interview_responses）。対話と要約の本文を持つ。
 * 公開しない。読むのは管理画面と、レポートを作るとき（#89）だけ。公開ページ・更新情報の
 * フィードからは読まない。
 */

export type InterviewResponse = typeof interviewResponses.$inferSelect;

export type NewInterviewResponse = {
  interviewId: number;
  transcript: InterviewTurn[];
  summary: string;
  stance: InterviewStance | null;
  consentVersion: string;
  now: Date;
};

/** 「送る」を押した回答を保存する。行の ID を返す。AI の確認は「まだ」で入る。 */
export async function insertInterviewResponse(
  db: Database,
  input: NewInterviewResponse
): Promise<number> {
  const [row] = await db
    .insert(interviewResponses)
    .values({
      interviewId: input.interviewId,
      transcript: input.transcript,
      summary: input.summary,
      stance: input.stance,
      consentVersion: input.consentVersion,
      answerCount: input.transcript.filter(
        (turn) => turn.role === "participant"
      ).length,
      submittedAt: toDbTimestamp(input.now),
    })
    .returning({ id: interviewResponses.id });
  return row.id;
}

/** AI の確認の結果を書く。回答が消えていれば何もしない。 */
export async function updateInterviewResponseAiCheck(
  db: Database,
  responseId: number,
  result: {
    status: Exclude<InterviewAiCheckStatus, "pending">;
    flags: InterviewAiFlag[];
    errorKind: string | null;
    checkedAt: Date;
  }
): Promise<void> {
  await db
    .update(interviewResponses)
    .set({
      aiCheckStatus: result.status,
      aiFlags: result.flags,
      aiCheckErrorKind: result.errorKind?.slice(0, 100) ?? null,
      aiCheckedAt: toDbTimestamp(result.checkedAt),
    })
    .where(eq(interviewResponses.id, responseId));
}

/** 管理画面用。回答1件（本文を含む）。なければ null。 */
export async function findInterviewResponseForAdmin(
  db: Database,
  responseId: number
): Promise<InterviewResponse | null> {
  const [row] = await db
    .select()
    .from(interviewResponses)
    .where(eq(interviewResponses.id, responseId));
  return row ?? null;
}

export type InterviewResponseFilter = {
  interviewId: number;
  /** 省略すると、すべて。 */
  reviewStatus?: InterviewReviewStatus;
};

function responseWhere(filter: InterviewResponseFilter) {
  return and(
    eq(interviewResponses.interviewId, filter.interviewId),
    filter.reviewStatus === undefined
      ? undefined
      : eq(interviewResponses.reviewStatus, filter.reviewStatus)
  );
}

export type InterviewResponseListItem = Pick<
  InterviewResponse,
  | "id"
  | "stance"
  | "answerCount"
  | "submittedAt"
  | "aiCheckStatus"
  | "aiFlags"
  | "reviewStatus"
  | "reviewedAt"
  | "reviewedByName"
> & {
  /** 要約の頭（一覧に出す）。 */
  summaryHead: string;
};

/** 要約の頭として出す長さ（文字）。 */
const SUMMARY_HEAD_LENGTH = 80;

/** 管理画面用。回答の一覧（新しく受け付けた順）。対話の本文は読まない。 */
export async function findInterviewResponsesForAdmin(
  db: Database,
  filter: InterviewResponseFilter & { limit: number; offset: number }
): Promise<InterviewResponseListItem[]> {
  return db
    .select({
      id: interviewResponses.id,
      stance: interviewResponses.stance,
      answerCount: interviewResponses.answerCount,
      submittedAt: interviewResponses.submittedAt,
      aiCheckStatus: interviewResponses.aiCheckStatus,
      aiFlags: interviewResponses.aiFlags,
      reviewStatus: interviewResponses.reviewStatus,
      reviewedAt: interviewResponses.reviewedAt,
      reviewedByName: interviewResponses.reviewedByName,
      summaryHead: sql<string>`substr(${interviewResponses.summary}, 1, ${SUMMARY_HEAD_LENGTH})`,
    })
    .from(interviewResponses)
    .where(responseWhere(filter))
    .orderBy(desc(interviewResponses.submittedAt), desc(interviewResponses.id))
    .limit(filter.limit)
    .offset(filter.offset);
}

/** 条件に合う回答の数。 */
export async function countInterviewResponses(
  db: Database,
  filter: InterviewResponseFilter
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(interviewResponses)
    .where(responseWhere(filter));
  return row?.count ?? 0;
}

/** 管理画面のトップに出す、すべてのインタビューの確認待ちの回答の数。 */
export async function countPendingInterviewResponses(
  db: Database
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(interviewResponses)
    .where(eq(interviewResponses.reviewStatus, "pending"));
  return row?.count ?? 0;
}

/**
 * 回答をレポートに含める・含めないとする。判断が変わったときだけ true を返す
 * （同じ判断をもう一度押しても、記録は残さない）。
 */
export async function reviewInterviewResponse(
  db: Database,
  responseId: number,
  decision: Exclude<InterviewReviewStatus, "pending">,
  actor: { id: string; name: string },
  now: Date
): Promise<boolean> {
  const updated = await db
    .update(interviewResponses)
    .set({
      reviewStatus: decision,
      reviewedAt: toDbTimestamp(now),
      reviewedByUserId: actor.id,
      reviewedByName: actor.name,
    })
    .where(
      and(
        eq(interviewResponses.id, responseId),
        sql`${interviewResponses.reviewStatus} <> ${decision}`
      )
    )
    .returning({ id: interviewResponses.id });
  return updated.length > 0;
}

/** 回答を消す（管理者が1件ずつ）。消した回答の番号と受け付けた日時を返す。なければ null。 */
export async function deleteInterviewResponse(
  db: Database,
  responseId: number
): Promise<{ id: number; interviewId: number; submittedAt: string } | null> {
  const [row] = await db
    .delete(interviewResponses)
    .where(eq(interviewResponses.id, responseId))
    .returning({
      id: interviewResponses.id,
      interviewId: interviewResponses.interviewId,
      submittedAt: interviewResponses.submittedAt,
    });
  return row ?? null;
}

export type IncludedInterviewResponse = Pick<
  InterviewResponse,
  "id" | "transcript" | "summary" | "stance" | "submittedAt"
>;

/**
 * レポート（#89）の材料。管理者が「含める」とした回答だけを、受け付けた順に返す。
 * 公開ページからは呼ばない（本文を含むため）。
 */
export async function findIncludedInterviewResponses(
  db: Database,
  interviewId: number
): Promise<IncludedInterviewResponse[]> {
  return db
    .select({
      id: interviewResponses.id,
      transcript: interviewResponses.transcript,
      summary: interviewResponses.summary,
      stance: interviewResponses.stance,
      submittedAt: interviewResponses.submittedAt,
    })
    .from(interviewResponses)
    .where(
      and(
        eq(interviewResponses.interviewId, interviewId),
        eq(interviewResponses.reviewStatus, "included")
      )
    )
    .orderBy(asc(interviewResponses.submittedAt), asc(interviewResponses.id));
}

/**
 * レポート（#89）の材料の見積もり。「含める」とした回答の番号（受け付けた順）と、要約と
 * 対話の文字数の合計（SQL で数える）。本文は読まない。
 */
export async function summarizeIncludedInterviewResponses(
  db: Database,
  interviewId: number
): Promise<{ responseIds: number[]; materialLength: number }> {
  const rows = await db
    .select({
      id: interviewResponses.id,
      length: sql<number>`length(${interviewResponses.summary}) + coalesce((select sum(length(json_extract(turn.value, '$.content'))) from json_each(${interviewResponses.transcript}) as turn), 0)`,
    })
    .from(interviewResponses)
    .where(
      and(
        eq(interviewResponses.interviewId, interviewId),
        eq(interviewResponses.reviewStatus, "included")
      )
    )
    .orderBy(asc(interviewResponses.submittedAt), asc(interviewResponses.id));
  return {
    responseIds: rows.map((row) => row.id),
    materialLength: rows.reduce((sum, row) => sum + Number(row.length), 0),
  };
}

/**
 * レポート（#89）の材料のうち、指定した番号の回答で、いまも「含める」のものだけを、
 * 受け付けた順に返す（起動したあとで「含めない」に変わった・消された回答は材料にしない）。
 * 公開ページからは呼ばない（本文を含むため）。
 */
export async function findIncludedInterviewResponsesByIds(
  db: Database,
  interviewId: number,
  responseIds: readonly number[]
): Promise<IncludedInterviewResponse[]> {
  if (responseIds.length === 0) {
    return [];
  }
  const rows: IncludedInterviewResponse[] = [];
  // D1 の1回の問い合わせに渡せる値の数に収まるよう、100件ずつ読む。
  for (let index = 0; index < responseIds.length; index += 100) {
    const chunk = responseIds.slice(index, index + 100);
    rows.push(
      ...(await db
        .select({
          id: interviewResponses.id,
          transcript: interviewResponses.transcript,
          summary: interviewResponses.summary,
          stance: interviewResponses.stance,
          submittedAt: interviewResponses.submittedAt,
        })
        .from(interviewResponses)
        .where(
          and(
            eq(interviewResponses.interviewId, interviewId),
            eq(interviewResponses.reviewStatus, "included"),
            inArray(interviewResponses.id, chunk)
          )
        ))
    );
  }
  return rows.sort((a, b) =>
    a.submittedAt === b.submittedAt
      ? a.id - b.id
      : a.submittedAt < b.submittedAt
        ? -1
        : 1
  );
}

/**
 * 回答の文（参加者の答えと要約）だけを読む。管理画面で、レポートの写しの疑いを確かめるため
 * （材料にした回答の番号で。消された回答は入らない）。公開ページからは呼ばない。
 */
export async function findInterviewResponseTextsByIds(
  db: Database,
  interviewId: number,
  responseIds: readonly number[]
): Promise<Pick<IncludedInterviewResponse, "transcript" | "summary">[]> {
  const rows: Pick<IncludedInterviewResponse, "transcript" | "summary">[] = [];
  for (let index = 0; index < responseIds.length; index += 100) {
    const chunk = responseIds.slice(index, index + 100);
    rows.push(
      ...(await db
        .select({
          transcript: interviewResponses.transcript,
          summary: interviewResponses.summary,
        })
        .from(interviewResponses)
        .where(
          and(
            eq(interviewResponses.interviewId, interviewId),
            inArray(interviewResponses.id, chunk)
          )
        ))
    );
  }
  return rows;
}
