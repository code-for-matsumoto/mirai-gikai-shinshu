import { z } from "zod";
import {
  normalizeReportPagePath,
  parseReportablePagePath,
} from "#src/features/error-reports/shared/utils/report-page-path.ts";
import { INTERVIEW_CONSENT_VERSION } from "../data/interview-consent.ts";
import {
  INTERVIEW_STANCES,
  type InterviewStance,
  type InterviewTurnRole,
} from "../types/interview-values.ts";
import {
  MAX_INTERVIEW_ANSWER_LENGTH,
  MAX_INTERVIEW_PAGE_PATH_LENGTH,
  MAX_INTERVIEW_QUESTION_LENGTH,
  MAX_INTERVIEW_QUESTIONS,
  MAX_INTERVIEW_SUMMARY_LENGTH,
  MIN_INTERVIEW_QUESTIONS,
} from "./interview-settings.ts";

/*
 * AI インタビューの API（/api/interview/next・summary・submit）に送る値。公開ページの画面
 * （ブラウザ）と、API（サーバー）の両方で使う。
 *
 * 対話の本文は、送る前はブラウザのメモリにだけ持ち、1問ごとに全部を送る（サーバーは
 * 「送る」まで保存しない）。入力の誤りの知らせは、ここに書いた決まった文だけにし、
 * 送られてきた値を含めない。
 */

export type InterviewTurnInput = { role: InterviewTurnRole; content: string };

export const INTERVIEW_ANSWER_REQUIRED_MESSAGE = "答えを書いてください";
export const INTERVIEW_ANSWER_TOO_LONG_MESSAGE = `答えは${MAX_INTERVIEW_ANSWER_LENGTH}文字までにしてください`;

/** 改行を LF にそろえる。 */
function normalizeNewlines(value: unknown): unknown {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value;
}

/** 参加者の答えの決まり。送る前（ブラウザ）にも、API で受けたときにも確かめる。 */
export const interviewAnswerSchema = z.preprocess(
  normalizeNewlines,
  z
    .string({ error: INTERVIEW_ANSWER_REQUIRED_MESSAGE })
    .trim()
    .min(1, { error: INTERVIEW_ANSWER_REQUIRED_MESSAGE })
    .max(MAX_INTERVIEW_ANSWER_LENGTH, {
      error: INTERVIEW_ANSWER_TOO_LONG_MESSAGE,
    })
);

const turnSchema = z.object({
  role: z.enum(["interviewer", "participant"]),
  content: z.preprocess(normalizeNewlines, z.string().trim().min(1)),
});

const transcriptSchema = z.array(turnSchema).max(MAX_INTERVIEW_QUESTIONS * 2);

/** 参加者の答えの数。 */
export function countAnswers(
  transcript: readonly InterviewTurnInput[]
): number {
  return transcript.filter((turn) => turn.role === "participant").length;
}

/**
 * 対話の形を確かめる。AI の質問から始まり、質問と答えが交互に並び、答えで終わる
 * （空は、まだ始めていない）。質問は MAX_INTERVIEW_QUESTIONS まで。それぞれの長さが
 * 上限の中にある。
 */
export function isValidTranscript(
  transcript: readonly InterviewTurnInput[]
): boolean {
  if (transcript.length % 2 !== 0) {
    return false;
  }
  if (transcript.length > MAX_INTERVIEW_QUESTIONS * 2) {
    return false;
  }
  for (const [index, turn] of transcript.entries()) {
    const expected: InterviewTurnRole =
      index % 2 === 0 ? "interviewer" : "participant";
    if (turn.role !== expected) {
      return false;
    }
    const limit =
      turn.role === "interviewer"
        ? MAX_INTERVIEW_QUESTION_LENGTH
        : MAX_INTERVIEW_ANSWER_LENGTH;
    if (turn.content.length === 0 || turn.content.length > limit) {
      return false;
    }
  }
  return true;
}

/** 要約と「送る」に進める対話か（答えが MIN_INTERVIEW_QUESTIONS 以上）。 */
export function isCompleteTranscript(
  transcript: readonly InterviewTurnInput[]
): boolean {
  return (
    isValidTranscript(transcript) &&
    countAnswers(transcript) >= MIN_INTERVIEW_QUESTIONS
  );
}

export type InterviewPage = {
  /** 議案のページのパス（`/sessions/2026-11-regular/bills/governor-1`）。 */
  pagePath: string;
  sessionSlug: string;
  billSlug: string;
};

export type InterviewNextInput = InterviewPage & {
  transcript: InterviewTurnInput[];
};

export type InterviewSummaryInput = InterviewNextInput;

export type InterviewSubmitInput = InterviewNextInput & {
  stance: InterviewStance | null;
  summary: string;
};

/**
 * 読めなかった理由。
 * - invalid: 形が違う
 * - consent_outdated: 同意した文面の版が、いまの版と違う（読み込み直してもらう）
 * - page_not_found: 議案のページのパスでない
 */
export type ReadInterviewInputResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: "invalid" | "consent_outdated" | "page_not_found" };

const baseSchema = z.object({
  pagePath: z.string().max(MAX_INTERVIEW_PAGE_PATH_LENGTH),
  consentVersion: z.string().max(20),
  transcript: transcriptSchema,
});

const submitSchema = baseSchema.extend({
  stance: z.enum(INTERVIEW_STANCES).nullable(),
  summary: z.preprocess(
    normalizeNewlines,
    z.string().trim().min(1).max(MAX_INTERVIEW_SUMMARY_LENGTH)
  ),
});

function readPage(raw: string): InterviewPage | null {
  const pagePath = normalizeReportPagePath(raw);
  const page = pagePath === null ? null : parseReportablePagePath(pagePath);
  if (pagePath === null || page?.kind !== "bill") {
    return null;
  }
  return {
    pagePath,
    sessionSlug: page.sessionSlug,
    billSlug: page.billSlug,
  };
}

function readBase<T extends z.infer<typeof baseSchema>>(
  parsed: T,
  complete: boolean
):
  | { ok: true; page: InterviewPage }
  | { ok: false; reason: "invalid" | "consent_outdated" | "page_not_found" } {
  if (parsed.consentVersion !== INTERVIEW_CONSENT_VERSION) {
    return { ok: false, reason: "consent_outdated" };
  }
  const valid = complete
    ? isCompleteTranscript(parsed.transcript)
    : isValidTranscript(parsed.transcript);
  if (!valid) {
    return { ok: false, reason: "invalid" };
  }
  const page = readPage(parsed.pagePath);
  if (page === null) {
    return { ok: false, reason: "page_not_found" };
  }
  return { ok: true, page };
}

/**
 * 次の質問をたずねる本文を読む。対話は空（始める）か、答えで終わる。
 * 答えが MAX_INTERVIEW_QUESTIONS そろっていたら、次の質問はない（要約に進む）。
 */
export function readInterviewNextInput(
  json: unknown
): ReadInterviewInputResult<InterviewNextInput> {
  const parsed = baseSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  const base = readBase(parsed.data, false);
  if (!base.ok) {
    return base;
  }
  return {
    ok: true,
    value: { ...base.page, transcript: parsed.data.transcript },
  };
}

/** 要約をたずねる本文を読む。答えが MIN_INTERVIEW_QUESTIONS 以上そろっていること。 */
export function readInterviewSummaryInput(
  json: unknown
): ReadInterviewInputResult<InterviewSummaryInput> {
  const parsed = baseSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  const base = readBase(parsed.data, true);
  if (!base.ok) {
    return base;
  }
  return {
    ok: true,
    value: { ...base.page, transcript: parsed.data.transcript },
  };
}

/** 「送る」の本文を読む。対話がそろい、要約があること。立場は選ばなくてよい。 */
export function readInterviewSubmitInput(
  json: unknown
): ReadInterviewInputResult<InterviewSubmitInput> {
  const parsed = submitSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  const base = readBase(parsed.data, true);
  if (!base.ok) {
    return base;
  }
  return {
    ok: true,
    value: {
      ...base.page,
      transcript: parsed.data.transcript,
      stance: parsed.data.stance,
      summary: parsed.data.summary,
    },
  };
}
