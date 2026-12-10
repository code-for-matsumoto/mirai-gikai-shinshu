import {
  type AssemblySession,
  findAssemblySessionByTerm,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  formatAssemblySessionSlug,
  parseAssemblySessionSlug,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { findLatestSucceededFetchRecord } from "#src/features/assembly-site/server/repositories/fetch-record-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  PetitionKind,
  PetitionResult,
} from "../../shared/types/petition-values.ts";
import { formatPetitionNumber } from "../../shared/utils/petition-number.ts";
import {
  formatPetitionSlug,
  parsePetitionSlug,
} from "../../shared/utils/petition-slug.ts";
import {
  findPublishedPetitionByNumber,
  findPublishedPetitionsBySessionId,
  type Petition,
} from "../repositories/petition-repository.ts";

/*
 * 公開ページ（会期の請願・陳情の一覧・1件のページ）に渡すデータを組み立てる。
 * 公開したものだけを読む（findPublished…）。画面に要る値だけを渡し、
 * 管理用の列（公開の状態・件名を手で直したか）は渡さない。
 * 請願者の名前と住所は、DB に持っていないので、ここにも出てこない。
 */

export type PetitionSessionInfo = { slug: string; name: string };

export type PetitionListItem = {
  slug: string;
  kind: PetitionKind;
  numberLabel: string;
  title: string;
  committeeName: string | null;
  /** 審査の結果。まだなければ null（審査中）。 */
  result: PetitionResult | null;
  decidedOn: string | null;
};

/** 出典のページと、その最終確認日（県議会サイトで最後に読めた日。日本時間）。 */
export type PetitionSource = { url: string; lastConfirmedOn: string | null };

function toSessionInfo(session: AssemblySession): PetitionSessionInfo {
  return {
    slug: formatAssemblySessionSlug(session),
    name: formatAssemblySessionName(session),
  };
}

function toListItem(petition: Petition): PetitionListItem {
  return {
    slug: formatPetitionSlug(petition),
    kind: petition.kind,
    numberLabel: formatPetitionNumber(petition),
    title: petition.title,
    committeeName: petition.committeeName,
    result: petition.result,
    decidedOn: petition.decidedOn,
  };
}

async function findSessionBySlug(
  db: Database,
  slug: string
): Promise<AssemblySession | null> {
  const term = parseAssemblySessionSlug(slug);
  return term ? findAssemblySessionByTerm(db, term) : null;
}

/** 出典の URL ごとに、最後に読めた日を引く。並びは渡した順で、重なりは除く。 */
async function loadSources(
  db: Database,
  urls: string[]
): Promise<PetitionSource[]> {
  return Promise.all(
    [...new Set(urls)].map(async (url) => {
      const record = await findLatestSucceededFetchRecord(db, url);
      return {
        url,
        lastConfirmedOn: record
          ? isoTimestampToJapanDate(record.fetchedAt)
          : null,
      };
    })
  );
}

export type PetitionListPageData = {
  session: PetitionSessionInfo;
  /** 請願 → 陳情、受理番号の順。 */
  petitions: PetitionListItem[];
  sources: PetitionSource[];
};

/** 会期の請願・陳情の一覧。会期がないか、公開したものがなければ null（404 にする）。 */
export async function loadPetitionListPage(
  db: Database,
  sessionSlug: string
): Promise<PetitionListPageData | null> {
  const session = await findSessionBySlug(db, sessionSlug);
  if (!session) {
    return null;
  }
  const rows = await findPublishedPetitionsBySessionId(db, session.id);
  if (rows.length === 0) {
    return null;
  }
  return {
    session: toSessionInfo(session),
    petitions: rows.map(toListItem),
    sources: await loadSources(
      db,
      rows.map((row) => row.sourceUrl)
    ),
  };
}

export type PetitionPageData = {
  session: PetitionSessionInfo;
  petition: PetitionListItem & {
    /** このサイトで情報を最後に更新した日（日本時間）。 */
    updatedOn: string | null;
  };
  source: PetitionSource;
};

/** 請願・陳情の1件のページ。会期・請願・陳情がないか、下書きなら null（404 にする）。 */
export async function loadPetitionPage(
  db: Database,
  sessionSlug: string,
  petitionSlug: string
): Promise<PetitionPageData | null> {
  const numbered = parsePetitionSlug(petitionSlug);
  if (!numbered) {
    return null;
  }
  const session = await findSessionBySlug(db, sessionSlug);
  if (!session) {
    return null;
  }
  const petition = await findPublishedPetitionByNumber(db, {
    sessionId: session.id,
    kind: numbered.kind,
    number: numbered.number,
  });
  if (!petition) {
    return null;
  }
  const [source] = await loadSources(db, [petition.sourceUrl]);
  return {
    session: toSessionInfo(session),
    petition: {
      ...toListItem(petition),
      updatedOn: isoTimestampToJapanDate(petition.updatedAt),
    },
    source,
  };
}
