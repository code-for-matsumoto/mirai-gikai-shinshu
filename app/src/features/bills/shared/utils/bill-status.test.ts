import { describe, expect, it } from "vitest";
import { BILL_STATUSES } from "../types/bill-status-values.ts";
import { BILL_RESULTS } from "../types/bill-values.ts";
import { BILL_STATUS_LABELS, getBillStatus } from "./bill-status.ts";

describe("getBillStatus", () => {
  it.each([
    ["passed", "adopted"],
    ["passed_as_is", "adopted"],
    ["consented", "adopted"],
    ["approved", "adopted"],
    ["passed_as_is_and_certified", "adopted"],
    ["rejected", "rejected"],
    ["not_consented", "rejected"],
    ["continued", "continued"],
    ["withdrawn", "ended"],
    ["unfinished", "ended"],
  ] as const)("結果 %s は %s", (result, expected) => {
    expect(getBillStatus({ numberSeries: "governor", result }, true)).toBe(
      expected
    );
  });

  it("すべての結果に状況がある", () => {
    for (const result of BILL_RESULTS) {
      expect(BILL_STATUSES, `${result} の状況`).toContain(
        getBillStatus({ numberSeries: "governor", result }, false)
      );
    }
  });

  it("結果のない専決処分の報告は、会期中でも「報告」", () => {
    expect(getBillStatus({ numberSeries: "report", result: null }, false)).toBe(
      "reported"
    );
    expect(getBillStatus({ numberSeries: "report", result: null }, true)).toBe(
      "reported"
    );
  });

  it("承認を求める報告は、結果があれば結果から決める", () => {
    expect(
      getBillStatus({ numberSeries: "report", result: "approved" }, true)
    ).toBe("adopted");
  });

  it("結果がなければ、会期中は審議中、閉会後は確認中", () => {
    expect(
      getBillStatus({ numberSeries: "governor", result: null }, false)
    ).toBe("pending");
    expect(getBillStatus({ numberSeries: "member", result: null }, true)).toBe(
      "unrecorded"
    );
  });
});

describe("BILL_STATUS_LABELS", () => {
  it("すべての状況に表示名がある", () => {
    for (const status of BILL_STATUSES) {
      expect(BILL_STATUS_LABELS[status]).not.toBe("");
    }
  });
});
