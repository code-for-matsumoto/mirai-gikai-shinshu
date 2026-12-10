import { describe, expect, it } from "vitest";
import {
  candidateDecisionFormSchema,
  countDismissTargets,
} from "./candidate-decision-form.ts";

describe("candidateDecisionFormSchema", () => {
  it("会期の候補を全部反映する", () => {
    expect(
      candidateDecisionFormSchema.parse({ op: "apply_all", sessionId: "3" })
    ).toEqual({ action: "apply", scope: "session", sessionId: 3 });
  });

  it("チェックした候補を反映する・反映しない", () => {
    expect(
      candidateDecisionFormSchema.parse({
        op: "apply_selected",
        sessionId: "3",
        ids: ["5", "7", "5"],
      })
    ).toEqual({ action: "apply", scope: "ids", ids: [5, 7] });
    expect(
      candidateDecisionFormSchema.parse({
        op: "dismiss_selected",
        sessionId: "3",
        ids: ["5"],
      })
    ).toEqual({ action: "dismiss", scope: "ids", ids: [5] });
  });

  it("1件だけのボタンは、チェックに関係なくその候補だけにする", () => {
    expect(
      candidateDecisionFormSchema.parse({
        op: "dismiss_one:12",
        sessionId: "3",
        ids: ["5", "7"],
      })
    ).toEqual({ action: "dismiss", scope: "ids", ids: [12] });
    expect(
      candidateDecisionFormSchema.parse({ op: "apply_one:9", sessionId: "3" })
    ).toEqual({ action: "apply", scope: "ids", ids: [9] });
  });

  it("選ばずに押したら、選ぶ欄のエラーにする", () => {
    const result = candidateDecisionFormSchema.safeParse({
      op: "apply_selected",
      sessionId: "3",
    });
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "ids",
    ]);
  });

  it("知らない操作を弾く", () => {
    for (const op of ["delete_all", "apply_one:0", "apply_one:abc", ""]) {
      expect(
        candidateDecisionFormSchema.safeParse({ op, sessionId: "3" }).success
      ).toBe(false);
    }
  });
});

describe("countDismissTargets", () => {
  it("反映しない操作のときだけ件数を返す", () => {
    expect(
      countDismissTargets({ op: "dismiss_selected", ids: ["1", "2"] })
    ).toBe(2);
    expect(countDismissTargets({ op: "dismiss_one:3" })).toBe(1);
    expect(countDismissTargets({ op: "apply_all" })).toBeNull();
    expect(countDismissTargets({})).toBeNull();
  });
});
