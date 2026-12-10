import {
  createAssemblySession,
  findAssemblySessionById,
  findAssemblySessionByTerm,
  findAssemblySessions,
  updateAssemblySessionFacts,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { formatPetitionNumber } from "#src/features/petitions/shared/utils/petition-number.ts";
import {
  type QuestionNoticeSaveResult,
  saveQuestionNoticeImport,
} from "#src/features/question-notices/server/services/save-question-notice-import.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  BillListKind,
  ListedSession,
  SessionTerm,
} from "../../shared/types/assembly-site-pages.ts";
import type { FetchedPageKind } from "../../shared/types/fetch-record-values.ts";
import type { ParseError } from "../../shared/types/parse-result.ts";
import { decodeHtml } from "../../shared/utils/decode-html.ts";
import { parseBillListPage } from "../../shared/utils/parse-bill-list-page.ts";
import { parsePetitionListPage } from "../../shared/utils/parse-petition-list-page.ts";
import { parseQuestionNoticePage } from "../../shared/utils/parse-question-notice-page.ts";
import { parseSchedulePage } from "../../shared/utils/parse-schedule-page.ts";
import { parseSessionListPage } from "../../shared/utils/parse-session-list-page.ts";
import { parseSessionPage } from "../../shared/utils/parse-session-page.ts";
import {
  type IncomingBill,
  planBillImport,
} from "../../shared/utils/plan-bill-import.ts";
import {
  type IncomingPetition,
  planPetitionImport,
} from "../../shared/utils/plan-petition-import.ts";
import { selectTargetSessions } from "../../shared/utils/select-target-sessions.ts";
import {
  applyBillImportPlan,
  findBillsForImport,
  findChangeCandidatesForImport,
} from "../repositories/bill-import-repository.ts";
import {
  createFetchRecord,
  findLatestSucceededFetchRecord,
} from "../repositories/fetch-record-repository.ts";
import {
  applyPetitionImportPlan,
  findPetitionCandidatesForImport,
  findPetitionsForImport,
} from "../repositories/petition-import-repository.ts";
import type { PageFetcher } from "./site-fetcher.ts";

/**
 * 県議会サイトの1ページを取得し、読み、DB に反映して、取得記録を残す。
 * Workflow の1ステップで1ページずつ呼ぶ。戻り値は、次のステップに渡す小さな値だけ。
 * 取得・読み取り・反映のどこで失敗しても例外は投げず、記録に残して null を返す
 * （ほかのページの取得は続ける）。
 */

export type ImportDeps = {
  db: Database;
  fetchPage: PageFetcher;
};

/** 失敗の内容の長さの上限（DB のエラーには SQL が入るため）。 */
const MAX_ERROR_MESSAGE_LENGTH = 500;

export type Handled<T> =
  | {
      ok: true;
      value: T;
      sessionId?: number;
      summary?: Record<string, unknown>;
    }
  | { ok: false; error: ParseError };

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, MAX_ERROR_MESSAGE_LENGTH);
}

function parseErrorText(error: ParseError): string {
  return `${error.message}: ${error.where}`.slice(0, MAX_ERROR_MESSAGE_LENGTH);
}

export async function readPage<T>(
  deps: ImportDeps,
  target: { url: string; pageKind: FetchedPageKind; sessionId?: number },
  handle: (html: string) => Promise<Handled<T>>
): Promise<T | null> {
  const { db } = deps;
  const base = {
    url: target.url,
    pageKind: target.pageKind,
    sessionId: target.sessionId ?? null,
  };

  let page: Awaited<ReturnType<PageFetcher>>;
  try {
    page = await deps.fetchPage(target.url);
  } catch (error) {
    await createFetchRecord(db, {
      ...base,
      outcome: "fetch_failed",
      errorKind: "network",
      errorMessage: errorText(error),
    });
    return null;
  }
  if (page.status < 200 || page.status >= 300) {
    await createFetchRecord(db, {
      ...base,
      httpStatus: page.status,
      outcome: "fetch_failed",
      errorKind: "http_status",
      errorMessage: `HTTP ${page.status}`,
    });
    return null;
  }

  const contentHash = await sha256Hex(page.body);
  const previous = await findLatestSucceededFetchRecord(db, target.url);
  const received = {
    ...base,
    httpStatus: page.status,
    contentHash,
    changed: previous ? previous.contentHash !== contentHash : true,
  };

  const html = decodeHtml(page.body, page.contentType);
  if (!html.ok) {
    await createFetchRecord(db, {
      ...received,
      outcome: "unreadable",
      errorKind: html.error.kind,
      errorMessage: parseErrorText(html.error),
    });
    return null;
  }

  let handled: Handled<T>;
  try {
    handled = await handle(html.value);
  } catch (error) {
    await createFetchRecord(db, {
      ...received,
      outcome: "import_failed",
      errorKind: "database",
      errorMessage: errorText(error),
    });
    return null;
  }
  if (!handled.ok) {
    await createFetchRecord(db, {
      ...received,
      outcome: "unreadable",
      errorKind: handled.error.kind,
      errorMessage: parseErrorText(handled.error),
    });
    return null;
  }
  await createFetchRecord(db, {
    ...received,
    sessionId: handled.sessionId ?? base.sessionId,
    outcome: "succeeded",
    summary: handled.summary ?? null,
  });
  return handled.value;
}

function termKey(term: SessionTerm): string {
  return `${term.kind}-${term.year}-${term.month}`;
}

/**
 * 定例会等の一覧を読み、今回見に行く会期を選ぶ。
 * terms を渡すと、日付に関係なくその会期を選ぶ（過去の会期を1回だけ取り込むとき）。
 */
export async function readSessionList(
  deps: ImportDeps,
  input: {
    url: string;
    today: string;
    terms?: SessionTerm[];
    maxSessions?: number;
  }
): Promise<ListedSession[] | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "session_list" },
    async (html) => {
      const listed = parseSessionListPage(html, input.url);
      if (!listed.ok) {
        return listed;
      }
      const known = await findAssemblySessions(deps.db);
      const targets = selectTargetSessions({
        listed: listed.value,
        known,
        today: input.today,
        terms: input.terms,
        maxSessions: input.maxSessions,
      });
      return {
        ok: true,
        value: targets,
        summary: {
          listed: listed.value.length,
          targets: targets.map(({ term }) => formatAssemblySessionName(term)),
        },
      };
    }
  );
}

export type SessionPageLinks = {
  sessionId: number;
  schedulePageUrl: string | null;
  billListPages: { kind: BillListKind; url: string }[];
  petitionListPageUrl: string | null;
  questionNoticePageUrl: string | null;
};

/** 会期のページを読み、会期を作るか出典の URL を更新して、辿る先を返す。 */
export async function readSessionPage(
  deps: ImportDeps,
  input: { url: string }
): Promise<SessionPageLinks | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "session" },
    async (html) => {
      const page = parseSessionPage(html, input.url);
      if (!page.ok) {
        return page;
      }
      const existing = await findAssemblySessionByTerm(
        deps.db,
        page.value.term
      );
      let sessionId: number;
      if (existing) {
        sessionId = existing.id;
        if (existing.sourceUrl !== input.url) {
          await updateAssemblySessionFacts(deps.db, existing.id, {
            sourceUrl: input.url,
          });
        }
      } else {
        const created = await createAssemblySession(deps.db, {
          ...page.value.term,
          sourceUrl: input.url,
        });
        sessionId = created.id;
      }
      return {
        ok: true,
        sessionId,
        value: {
          sessionId,
          schedulePageUrl: page.value.schedulePageUrl,
          billListPages: page.value.billListPages,
          petitionListPageUrl: page.value.petitionListPageUrl,
          questionNoticePageUrl: page.value.questionNoticePageUrl,
        },
        summary: {
          session: formatAssemblySessionName(page.value.term),
          created: !existing,
          billListPages: page.value.billListPages.length,
        },
      };
    }
  );
}

/** 会期日程のページを読み、会期の開会日と閉会日を更新する。 */
export async function readSchedulePage(
  deps: ImportDeps,
  input: { url: string; sessionId: number }
): Promise<boolean> {
  const result = await readPage(
    deps,
    { url: input.url, pageKind: "schedule", sessionId: input.sessionId },
    async (html) => {
      const schedule = parseSchedulePage(html);
      if (!schedule.ok) {
        return schedule;
      }
      const session = await findAssemblySessionById(deps.db, input.sessionId);
      if (!session || termKey(session) !== termKey(schedule.value.term)) {
        return {
          ok: false,
          error: {
            kind: "heading_not_found",
            where: formatAssemblySessionName(schedule.value.term),
            message: "会期日程の会期が、辿ってきた会期と違う",
          },
        };
      }
      const changes = {
        ...(session.openedOn !== schedule.value.openedOn && {
          openedOn: schedule.value.openedOn,
        }),
        ...(session.closedOn !== schedule.value.closedOn && {
          closedOn: schedule.value.closedOn,
        }),
      };
      await updateAssemblySessionFacts(deps.db, session.id, changes);
      return {
        ok: true,
        value: true,
        summary: {
          openedOn: schedule.value.openedOn,
          closedOn: schedule.value.closedOn,
          updated: Object.keys(changes),
        },
      };
    }
  );
  return result ?? false;
}

export type BillListSummary = {
  bills: number;
  created: number;
  updated: number;
  candidatesCreated: number;
  candidatesUpdated: number;
  candidatesDeleted: number;
  unchanged: number;
  /** このページから取り込んだのに、ページから消えた議案の番号。 */
  missing: string[];
  /** DB にない会期の議案（取り込んでいない）。 */
  skippedSessions: string[];
};

/**
 * 議案の一覧のページを読み、取り込みの決まり（planBillImport）に従って DB に反映する。
 * 前の会期の議案（継続審査）は、その会期が DB にあればその会期の議案として扱い、
 * なければ取り込まずに記録に残す。
 */
export async function readBillListPage(
  deps: ImportDeps,
  input: { url: string; sessionId: number }
): Promise<BillListSummary | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "bill_list", sessionId: input.sessionId },
    async (html) => {
      const parsedBills = parseBillListPage(html);
      if (!parsedBills.ok) {
        return parsedBills;
      }
      const sessions = await findAssemblySessions(deps.db);
      const sessionIdByTerm = new Map(
        sessions.map((session) => [termKey(session), session.id])
      );
      const incoming: IncomingBill[] = [];
      const skippedSessions = new Set<string>();
      for (const { term, ...bill } of parsedBills.value) {
        const sessionId = term
          ? sessionIdByTerm.get(termKey(term))
          : input.sessionId;
        if (sessionId === undefined) {
          skippedSessions.add(term ? formatAssemblySessionName(term) : "");
          continue;
        }
        incoming.push({ ...bill, sessionId });
      }

      const sessionIds = [
        ...new Set([
          input.sessionId,
          ...incoming.map((bill) => bill.sessionId),
        ]),
      ];
      const plan = planBillImport({
        pageUrl: input.url,
        incoming,
        existingBills: await findBillsForImport(deps.db, sessionIds),
        existingCandidates: await findChangeCandidatesForImport(
          deps.db,
          sessionIds
        ),
      });
      await applyBillImportPlan(deps.db, plan, input.url);

      const summary: BillListSummary = {
        bills: parsedBills.value.length,
        created: plan.creates.length,
        updated: plan.updates.length,
        candidatesCreated: plan.candidateCreates.length,
        candidatesUpdated: plan.candidateUpdates.length,
        candidatesDeleted: plan.candidateDeletes.length,
        unchanged: plan.unchanged,
        missing: plan.missing.map((bill) =>
          formatBillNumber({ series: bill.numberSeries, number: bill.number })
        ),
        skippedSessions: [...skippedSessions],
      };
      return { ok: true, value: summary, summary };
    }
  );
}

export type PetitionListSummary = {
  petitions: number;
  created: number;
  updated: number;
  candidatesCreated: number;
  candidatesUpdated: number;
  candidatesDeleted: number;
  unchanged: number;
  /** このページから取り込んだのに、ページから消えた請願・陳情の受理番号。 */
  missing: string[];
  /** DB にない会期に付託されたもの（取り込んでいない）。 */
  skippedSessions: string[];
};

/**
 * 請願・陳情の一覧のページを読み、取り込みの決まり（planPetitionImport）に従って DB に反映する。
 * 前の会期に付託されたもの（「令和8年6月定例会付託分」）は、その会期が DB にあれば
 * その会期のものとして扱い、なければ取り込まずに記録に残す。
 * 請願者・陳情者の名前と住所は、読み取り（parsePetitionListPage）の段階で読まないので、
 * DB にも取得記録（summary・error_message）にも入らない。
 */
export async function readPetitionListPage(
  deps: ImportDeps,
  input: { url: string; sessionId: number }
): Promise<PetitionListSummary | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "petition_list", sessionId: input.sessionId },
    async (html) => {
      const page = parsePetitionListPage(html);
      if (!page.ok) {
        return page;
      }
      const session = await findAssemblySessionById(deps.db, input.sessionId);
      if (!session || termKey(session) !== termKey(page.value.term)) {
        return {
          ok: false,
          error: {
            kind: "heading_not_found",
            where: "大見出し",
            message: "請願・陳情のページの会期が、辿ってきた会期と違う",
          },
        };
      }
      const sessions = await findAssemblySessions(deps.db);
      const sessionIdByTerm = new Map(
        sessions.map((item) => [termKey(item), item.id])
      );
      const incoming: IncomingPetition[] = [];
      const skippedSessions = new Set<string>();
      for (const { term, ...petition } of page.value.petitions) {
        const sessionId = term
          ? sessionIdByTerm.get(termKey(term))
          : input.sessionId;
        if (sessionId === undefined) {
          skippedSessions.add(term ? formatAssemblySessionName(term) : "");
          continue;
        }
        incoming.push({ ...petition, sessionId });
      }

      const sessionIds = [
        ...new Set([
          input.sessionId,
          ...incoming.map((petition) => petition.sessionId),
        ]),
      ];
      const plan = planPetitionImport({
        pageUrl: input.url,
        incoming,
        existingPetitions: await findPetitionsForImport(deps.db, sessionIds),
        existingCandidates: await findPetitionCandidatesForImport(
          deps.db,
          sessionIds
        ),
      });
      await applyPetitionImportPlan(deps.db, plan, input.url);

      const summary: PetitionListSummary = {
        petitions: page.value.petitions.length,
        created: plan.creates.length,
        updated: plan.updates.length,
        candidatesCreated: plan.candidateCreates.length,
        candidatesUpdated: plan.candidateUpdates.length,
        candidatesDeleted: plan.candidateDeletes.length,
        unchanged: plan.unchanged,
        missing: plan.missing.map((petition) => formatPetitionNumber(petition)),
        skippedSessions: [...skippedSessions],
      };
      return { ok: true, value: summary, summary };
    }
  );
}

export type QuestionNoticeSummary = {
  /** 読んだ発言者の数。 */
  speakers: number;
  /** 読んだ質問の項目の数。 */
  topics: number;
  /** 版をどうしたか（下書きを作った・確かめた・公開している版と同じ・「公開しない」とした版と同じ）。 */
  action: QuestionNoticeSaveResult["action"];
  /** 名簿にない表記で、確認待ちになった発言者の数。 */
  pendingSpeakers: number;
};

/**
 * 発言通告のページを読み、会期の版にする（saveQuestionNoticeImport）。
 * ページの会期が、辿ってきた会期と違えば読めなかったことにする。
 * 公開している版は書き換えず、内容が変わっていれば下書きを作る。
 */
export async function readQuestionNoticePage(
  deps: ImportDeps,
  input: { url: string; sessionId: number }
): Promise<QuestionNoticeSummary | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "question_notice", sessionId: input.sessionId },
    async (html) => {
      const page = parseQuestionNoticePage(html);
      if (!page.ok) {
        return page;
      }
      const session = await findAssemblySessionById(deps.db, input.sessionId);
      if (!session || termKey(session) !== termKey(page.value.term)) {
        return {
          ok: false,
          error: {
            kind: "heading_not_found",
            where: "見出し",
            message: "発言通告のページの会期が、辿ってきた会期と違う",
          },
        };
      }
      const saved = await saveQuestionNoticeImport(deps.db, {
        sessionId: session.id,
        sourceUrl: input.url,
        entries: page.value.entries,
      });
      const summary: QuestionNoticeSummary = {
        speakers: saved.speakers,
        topics: page.value.entries.reduce(
          (sum, entry) => sum + entry.topics.length,
          0
        ),
        action: saved.action,
        pendingSpeakers: saved.pendingSpeakers,
      };
      return { ok: true, value: summary, summary };
    }
  );
}
