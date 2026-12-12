import { describe, expect, it } from "vitest";
import { INTERVIEW_CONSENT_VERSION } from "../data/interview-consent.ts";
import {
  countAnswers,
  interviewAnswerSchema,
  isCompleteTranscript,
  isValidTranscript,
  readInterviewNextInput,
  readInterviewSubmitInput,
  readInterviewSummaryInput,
} from "./interview-input.ts";
import {
  MAX_INTERVIEW_ANSWER_LENGTH,
  MAX_INTERVIEW_QUESTION_LENGTH,
} from "./interview-settings.ts";

const PAGE = "/sessions/2026-11-regular/bills/governor-1";

function transcript(answers: number) {
  return Array.from({ length: answers }, (_, index) => [
    { role: "interviewer" as const, content: `質問${index}` },
    { role: "participant" as const, content: `答え${index}` },
  ]).flat();
}

function body(answers: number, extra: Record<string, unknown> = {}) {
  return {
    pagePath: PAGE,
    consentVersion: INTERVIEW_CONSENT_VERSION,
    transcript: transcript(answers),
    ...extra,
  };
}

describe("interview-input", () => {
  it("答えの欄: 空と長すぎるものを断り、改行をそろえる", () => {
    expect(interviewAnswerSchema.safeParse("  ").success).toBe(false);
    expect(
      interviewAnswerSchema.safeParse(
        "あ".repeat(MAX_INTERVIEW_ANSWER_LENGTH + 1)
      ).success
    ).toBe(false);
    expect(interviewAnswerSchema.parse(" a\r\nb ")).toBe("a\nb");
  });

  it("対話の形: 質問から始まり、交互に並び、答えで終わる。8問まで", () => {
    expect(isValidTranscript([])).toBe(true);
    expect(isValidTranscript(transcript(8))).toBe(true);
    expect(isValidTranscript(transcript(9))).toBe(false);
    expect(isValidTranscript(transcript(1).slice(0, 1))).toBe(false);
    expect(isValidTranscript([...transcript(1)].reverse())).toBe(false);
    expect(
      isValidTranscript([
        {
          role: "interviewer",
          content: "あ".repeat(MAX_INTERVIEW_QUESTION_LENGTH + 1),
        },
        { role: "participant", content: "答え" },
      ])
    ).toBe(false);
    expect(countAnswers(transcript(3))).toBe(3);
    expect(isCompleteTranscript(transcript(4))).toBe(false);
    expect(isCompleteTranscript(transcript(5))).toBe(true);
  });

  it("次の質問: 議案のページのパスを読み、クエリを落とす", () => {
    expect(
      readInterviewNextInput(body(0, { pagePath: `${PAGE}?x=1#a` }))
    ).toEqual({
      ok: true,
      value: {
        pagePath: PAGE,
        sessionSlug: "2026-11-regular",
        billSlug: "governor-1",
        transcript: [],
      },
    });
  });

  it("同意した文面の版が違えば consent_outdated、議案のページでなければ page_not_found", () => {
    expect(readInterviewNextInput(body(0, { consentVersion: "old" }))).toEqual({
      ok: false,
      reason: "consent_outdated",
    });
    for (const pagePath of ["/corrections", "//evil.example/x", "/../admin"]) {
      expect(readInterviewNextInput(body(0, { pagePath }))).toEqual({
        ok: false,
        reason: "page_not_found",
      });
    }
    expect(readInterviewNextInput("x")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("要約と送るは、答えが5つ以上そろっていること。送るは要約と立場（任意）を読む", () => {
    expect(readInterviewSummaryInput(body(4))).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(readInterviewSummaryInput(body(5)).ok).toBe(true);
    const submit = readInterviewSubmitInput(
      body(5, { stance: null, summary: " 要約\r\n2行目 " })
    );
    expect(submit).toMatchObject({
      ok: true,
      value: { stance: null, summary: "要約\n2行目" },
    });
    expect(
      readInterviewSubmitInput(body(5, { stance: "for", summary: "要約" }))
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      readInterviewSubmitInput(body(5, { stance: "resident", summary: "" }))
    ).toEqual({ ok: false, reason: "invalid" });
  });
});
