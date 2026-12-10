import { describe, expect, it } from "vitest";
import {
  activeRunCutoff,
  isStalledImportRun,
  reconcileImportRun,
  toDbTimestamp,
} from "./import-run-state.ts";

const NOW = new Date("2026-12-10T05:00:00.123Z");

describe("toDbTimestamp", () => {
  it("ミリ秒を落として、DB の時刻の形にする", () => {
    expect(toDbTimestamp(NOW)).toBe("2026-12-10T05:00:00Z");
  });
});

describe("activeRunCutoff", () => {
  it("30分前の時刻を返す", () => {
    expect(activeRunCutoff(NOW)).toBe("2026-12-10T04:30:00Z");
  });
});

describe("isStalledImportRun", () => {
  it("30分より前に始まって実行中のままなら、止まっている可能性がある", () => {
    expect(
      isStalledImportRun(
        { status: "running", startedAt: "2026-12-10T04:29:59Z" },
        NOW
      )
    ).toBe(true);
  });

  it("始まって30分たっていなければ、止まっているとみなさない", () => {
    expect(
      isStalledImportRun(
        { status: "running", startedAt: "2026-12-10T04:30:00Z" },
        NOW
      )
    ).toBe(false);
  });

  it("終わった実行は、古くても止まっているとみなさない", () => {
    expect(
      isStalledImportRun(
        { status: "failed", startedAt: "2026-12-09T00:00:00Z" },
        NOW
      )
    ).toBe(false);
  });
});

describe("reconcileImportRun", () => {
  const recent = "2026-12-10T04:58:00Z";
  const old = "2026-12-10T03:00:00Z";

  it("終わった Workflow は、出力を結果にして成功にする", () => {
    expect(
      reconcileImportRun({
        startedAt: recent,
        state: { status: "complete", output: { pages: 6 } },
        now: NOW,
      })
    ).toEqual({ status: "succeeded", result: { pages: 6 } });
  });

  it("出力がオブジェクトでなければ、空の結果にする", () => {
    expect(
      reconcileImportRun({
        startedAt: recent,
        state: { status: "complete", output: "done" },
        now: NOW,
      })
    ).toEqual({ status: "succeeded", result: {} });
  });

  it("失敗した Workflow は、エラーの文言で失敗にする", () => {
    expect(
      reconcileImportRun({
        startedAt: recent,
        state: { status: "errored", error: { message: "boom" } },
        now: NOW,
      })
    ).toEqual({ status: "failed", errorMessage: "boom" });
    expect(
      reconcileImportRun({
        startedAt: recent,
        state: { status: "errored", error: null },
        now: NOW,
      })
    ).toEqual({ status: "failed", errorMessage: "途中で失敗した" });
  });

  it("止められた Workflow は失敗にする", () => {
    expect(
      reconcileImportRun({
        startedAt: recent,
        state: { status: "terminated" },
        now: NOW,
      })
    ).toMatchObject({ status: "failed" });
  });

  it("実行中・待機中の Workflow は、そのままにする", () => {
    for (const status of ["queued", "running", "waiting", "paused"]) {
      expect(
        reconcileImportRun({ startedAt: old, state: { status }, now: NOW })
      ).toBeNull();
    }
  });

  it("見つからないインスタンスは、始まってから30分を過ぎていれば失敗にする", () => {
    expect(
      reconcileImportRun({ startedAt: recent, state: null, now: NOW })
    ).toBeNull();
    expect(
      reconcileImportRun({ startedAt: old, state: null, now: NOW })
    ).toMatchObject({ status: "failed" });
  });
});
