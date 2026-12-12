import { describe, expect, it } from "vitest";
import { INTERVIEW_CONSENT_ITEMS } from "../data/interview-consent.ts";
import { canRetryInterviewAiCheck } from "./interview-ai-check.ts";
import {
  readInterviewFailureReason,
  readInterviewNextResponse,
  readInterviewSummaryResponse,
} from "./interview-api.ts";
import {
  formatJapanMinute,
  interviewAuditEntry,
  interviewIntakeAuditEntry,
  interviewResponseAuditEntry,
} from "./interview-audit-entries.ts";
import {
  findOpenBlockers,
  interviewResponseQuerySchema,
  interviewSettingsFormSchema,
} from "./interview-forms.ts";
import {
  getPublicPathsForInterviews,
  interviewHref,
} from "./interview-paths.ts";

const ACTOR = { id: "admin-1", name: "管理者" };
const SOURCE = {
  bill: { id: 1, numberSeries: "governor" as const, number: 1 },
  session: { id: 1, kind: "regular" as const, year: 2026, month: 11 },
};

describe("AI インタビューの管理画面と API の小さな関数", () => {
  it("設定のフォーム: 空の柱を外し、重なりを外し、改行を空白にする", () => {
    const parsed = interviewSettingsFormSchema.parse({
      goal: " 聞きたい\r\nこと ",
      pillars: ["柱1", "", "柱1", "柱\n2"],
    });
    expect(parsed).toEqual({
      goal: "聞きたい\nこと",
      pillars: ["柱1", "柱 2"],
    });
    expect(
      interviewSettingsFormSchema.parse({ goal: "", pillars: "柱" })
    ).toEqual({ goal: "", pillars: ["柱"] });
    expect(
      interviewSettingsFormSchema.safeParse({
        goal: "",
        pillars: ["1", "2", "3", "4", "5", "6"],
      }).success
    ).toBe(false);
  });

  it("開く条件が足りないところを返す", () => {
    expect(findOpenBlockers({ goal: "", pillars: ["1", "2"] })).toEqual({
      goal: expect.any(String),
      pillars: expect.any(String),
    });
    expect(
      findOpenBlockers({ goal: "目的", pillars: ["1", "2", "3"] })
    ).toEqual({});
  });

  it("回答の絞り込みのクエリ: 既定は確認待ち、知らない値も確認待ち", () => {
    expect(interviewResponseQuerySchema.parse({})).toEqual({
      review: "pending",
      page: 1,
    });
    expect(
      interviewResponseQuerySchema.parse({ review: "x", page: "-1" })
    ).toEqual({ review: "pending", page: 1 });
    expect(
      interviewResponseQuerySchema.parse({ review: "all", page: "3" })
    ).toEqual({ review: "all", page: 3 });
  });

  it("AI の確認をやり直せるのは、失敗したものと、10分より長く「まだ」のもの", () => {
    const now = new Date("2026-12-11T01:00:00Z");
    const at = (minutesAgo: number) =>
      new Date(now.getTime() - minutesAgo * 60 * 1000).toISOString();
    expect(
      canRetryInterviewAiCheck(
        { aiCheckStatus: "failed", submittedAt: at(0) },
        now
      )
    ).toBe(true);
    expect(
      canRetryInterviewAiCheck(
        { aiCheckStatus: "pending", submittedAt: at(5) },
        now
      )
    ).toBe(false);
    expect(
      canRetryInterviewAiCheck(
        { aiCheckStatus: "pending", submittedAt: at(11) },
        now
      )
    ).toBe(true);
    expect(
      canRetryInterviewAiCheck(
        { aiCheckStatus: "done", submittedAt: at(60) },
        now
      )
    ).toBe(false);
  });

  it("操作の記録: 対象の名前は議案・番号・日時だけ", () => {
    expect(formatJapanMinute("2026-12-11T05:30:00Z")).toBe("2026-12-11 14:30");
    expect(
      interviewAuditEntry(
        ACTOR,
        { id: 3, billLabel: "第1号 見本条例案" },
        "interview_opened"
      ).target
    ).toEqual({
      type: "interview",
      id: 3,
      label: "第1号 見本条例案 の AI インタビュー",
    });
    expect(
      interviewResponseAuditEntry(
        ACTOR,
        {
          id: 9,
          billLabel: "第1号 見本条例案",
          submittedAt: "2026-12-11T05:30:00Z",
        },
        "interview_response_deleted"
      ).target.label
    ).toBe(
      "第1号 見本条例案 の AI インタビューの回答 #9（2026-12-11 14:30 に受け付け）"
    );
    expect(interviewIntakeAuditEntry(ACTOR, false).action).toBe(
      "interview_intake_stopped"
    );
  });

  it("公開ページのパス: 議案のページとインタビューのページ（重ならない）", () => {
    expect(interviewHref("2026-11-regular", "governor-1")).toBe(
      "/sessions/2026-11-regular/bills/governor-1/interview"
    );
    expect(getPublicPathsForInterviews([SOURCE, SOURCE])).toEqual([
      "/sessions/2026-11-regular/bills/governor-1",
      "/sessions/2026-11-regular/bills/governor-1/interview",
      "/sessions/2026-11-regular/bills/governor-1/interview/report",
    ]);
  });

  it("API の応答を読む。知らない理由は error", () => {
    expect(readInterviewFailureReason({ reason: "site_busy" })).toBe(
      "site_busy"
    );
    expect(readInterviewFailureReason({ reason: "x" })).toBe("error");
    expect(readInterviewFailureReason(null)).toBe("error");
    expect(
      readInterviewNextResponse({ ok: true, kind: "question", question: "q" })
    ).toEqual({ ok: true, kind: "question", question: "q" });
    expect(
      readInterviewNextResponse({ ok: true, kind: "question", question: " " })
    ).toBeNull();
    expect(readInterviewNextResponse({ ok: true, kind: "finished" })).toEqual({
      ok: true,
      kind: "finished",
    });
    expect(readInterviewSummaryResponse({ ok: true, summary: "s" })).toEqual({
      ok: true,
      summary: "s",
    });
    expect(readInterviewSummaryResponse({ ok: false })).toBeNull();
  });

  it("同意の文に、運営者が決めたこと（公開の範囲・期間・取り消し・送り先）が入っている", () => {
    const text = INTERVIEW_CONSENT_ITEMS.join("\n");
    expect(text).toContain("だれでも参考にできます");
    expect(text).toContain("1人ずつの答え");
    expect(text).toContain("期間は、決めていません");
    expect(text).toContain("取り消したり");
    expect(text).toContain("Anthropic");
  });
});
