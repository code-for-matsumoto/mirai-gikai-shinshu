import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type {
  BillNumberSeries,
  BillResult,
} from "#src/features/bills/shared/types/bill-values.ts";
import type {
  PetitionKind,
  PetitionResult,
} from "#src/features/petitions/shared/types/petition-values.ts";

/** 会期を指す種別・年・月（令和8年11月定例会なら regular・2026・11）。 */
export type SessionTerm = {
  kind: AssemblySessionKind;
  year: number;
  month: number;
};

/** 定例会等の一覧に載っている会期と、そのページの URL。 */
export type ListedSession = {
  term: SessionTerm;
  url: string;
};

/**
 * 議案の一覧のページの区分。会期のページのリンクの文字で見分ける。
 * 専決処分の報告は、いまは知事提出議案のページに載っているが、
 * 別のページになったときのために区分を持つ。
 */
export const BILL_LIST_KINDS = [
  "governor",
  "report",
  "member",
  "committee",
] as const;
export type BillListKind = (typeof BILL_LIST_KINDS)[number];

/** 会期のページから辿るリンク。 */
export type SessionPage = {
  term: SessionTerm;
  schedulePageUrl: string | null;
  billListPages: { kind: BillListKind; url: string }[];
  /** 「請願・陳情（令和8年11月定例会）」のページ。なければ null。 */
  petitionListPageUrl: string | null;
  /** 「発言通告（令和8年11月定例会）」のページ。なければ null。 */
  questionNoticePageUrl: string | null;
};

/** 会期日程のページから読んだ、開会日と閉会日。 */
export type SessionSchedule = {
  term: SessionTerm;
  openedOn: string;
  closedOn: string;
};

/** 議案の一覧のページの、1件の議案。 */
export type ParsedBill = {
  /**
   * 議案が出された会期。前の会期で継続審査になった議案は、
   * 「令和8年9月定例会提出分」のような見出しの下に載る。
   * その見出しがなければ、ページの大見出しの会期。どちらも読めなければ null
   * （呼び出し側で、辿ってきた会期とする）。
   */
  term: SessionTerm | null;
  numberSeries: BillNumberSeries;
  number: number;
  title: string;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
};

/**
 * 請願・陳情の一覧のページの、1件の請願・陳情。
 * 請願者・陳情者の名前と住所は、ページに載っていても読まない（型にも持たない）。
 */
export type ParsedPetition = {
  /**
   * 付託された会期。前の会期で継続審査になったものは、「令和8年6月定例会付託分」の
   * 一文の下の表に載る。その一文がなければ null（呼び出し側で、辿ってきた会期とする）。
   */
  term: SessionTerm | null;
  kind: PetitionKind;
  number: number;
  title: string;
  /** 審査の結果。まだ（審査中）なら null。 */
  result: PetitionResult | null;
  /** 結果が決まった日（取下げは許可された日）。表の上の一文になければ null。 */
  decidedOn: string | null;
};
