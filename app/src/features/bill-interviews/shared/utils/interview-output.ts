import { z } from "zod";
import type { InterviewAiFlag } from "../types/interview-values.ts";
import {
  MAX_INTERVIEW_PILLAR_LENGTH,
  MAX_INTERVIEW_PILLARS,
  MAX_INTERVIEW_QUESTION_LENGTH,
  MAX_INTERVIEW_SUMMARY_LENGTH,
  MIN_INTERVIEW_QUESTIONS,
} from "./interview-settings.ts";

/*
 * AI インタビューで、モデルに返させる形（構造化出力）と、返ってきたものを確かめる関数。
 * 確かめる関数は、モデルが返した文を、記録やエラーの文言に入れない（形と長さだけを見る）。
 */

export const interviewQuestionOutputSchema = z.object({
  /** 終えるとき true。 */
  done: z.boolean(),
  /** 次の質問。終えるときは空。 */
  question: z.string(),
});

export const interviewSummaryOutputSchema = z.object({
  summary: z.string(),
});

export const interviewModerationOutputSchema = z.object({
  personalInfo: z.boolean(),
  abuse: z.boolean(),
  offTopic: z.boolean(),
});

export const interviewPillarOutputSchema = z.object({
  pillars: z.array(z.string()),
});

/** 文を1つの段落にそろえる（前後の空白を外し、続く空白と改行を1つの空白にする）。 */
function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export type CheckedQuestion =
  | { ok: true; kind: "question"; question: string }
  | { ok: true; kind: "finished" }
  | { ok: false; reason: "invalid_shape" | "empty" | "too_long" };

/**
 * 次の質問の出力を確かめる。answers はこれまでの参加者の答えの数。
 * 最低の数（MIN_INTERVIEW_QUESTIONS）の答えがそろう前は、終えさせない（質問がなければ失敗）。
 */
export function checkQuestionOutput(
  output: unknown,
  answers: number
): CheckedQuestion {
  const parsed = interviewQuestionOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, reason: "invalid_shape" };
  }
  const question = squash(parsed.data.question);
  if (parsed.data.done && answers >= MIN_INTERVIEW_QUESTIONS) {
    return { ok: true, kind: "finished" };
  }
  if (question === "") {
    return { ok: false, reason: "empty" };
  }
  if (question.length > MAX_INTERVIEW_QUESTION_LENGTH) {
    return { ok: false, reason: "too_long" };
  }
  return { ok: true, kind: "question", question };
}

export type CheckedSummary =
  | { ok: true; summary: string }
  | { ok: false; reason: "invalid_shape" | "empty" | "too_long" };

/** 要約の出力を確かめる。段落の区切り（空行）は残し、行の前後の空白を外す。 */
export function checkSummaryOutput(output: unknown): CheckedSummary {
  const parsed = interviewSummaryOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, reason: "invalid_shape" };
  }
  const summary = parsed.data.summary
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (summary === "") {
    return { ok: false, reason: "empty" };
  }
  if (summary.length > MAX_INTERVIEW_SUMMARY_LENGTH) {
    return { ok: false, reason: "too_long" };
  }
  return { ok: true, summary };
}

/** 確かめの出力から、印の一覧を作る。形が違えば null。 */
export function toModerationFlags(output: unknown): InterviewAiFlag[] | null {
  const parsed = interviewModerationOutputSchema.safeParse(output);
  if (!parsed.success) {
    return null;
  }
  const flags: InterviewAiFlag[] = [];
  if (parsed.data.personalInfo) {
    flags.push("personal_info");
  }
  if (parsed.data.abuse) {
    flags.push("abuse");
  }
  if (parsed.data.offTopic) {
    flags.push("off_topic");
  }
  return flags;
}

/**
 * 柱の案の出力を確かめる。空と重なりを外し、長すぎるものを外して、MAX_INTERVIEW_PILLARS
 * 個までにする。形が違えば null。数が少なくても返す（管理者が足す）。
 */
export function toPillarSuggestions(output: unknown): string[] | null {
  const parsed = interviewPillarOutputSchema.safeParse(output);
  if (!parsed.success) {
    return null;
  }
  const pillars = parsed.data.pillars
    .map(squash)
    .filter(
      (pillar) => pillar !== "" && pillar.length <= MAX_INTERVIEW_PILLAR_LENGTH
    );
  return [...new Set(pillars)].slice(0, MAX_INTERVIEW_PILLARS);
}
