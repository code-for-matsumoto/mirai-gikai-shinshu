import { describe, expect, it } from "vitest";
import {
  batchItemStatusLabel,
  batchStartConfirmation,
  toAiDraftBatchView,
} from "./ai-draft-batch-views.ts";

const BATCH = {
  id: 7,
  status: "running" as const,
  stopReason: null,
  startedAt: "2026-12-11T01:00:00Z",
  lastProgressAt: "2026-12-11T01:40:00Z",
  finishedAt: null,
  actorName: "まとめる人",
  modelId: "claude-sonnet-5-5",
  sources: [{}, {}],
  sourceTextLength: 18_000,
  targetCount: 40,
  succeededCount: 10,
  failedCount: 1,
  skippedCount: 1,
  inputTokens: 300_000,
  outputTokens: 50_000,
  cacheReadTokens: 200_000,
  estimatedCostMicroUsd: 1_234_567,
  costLimitMicroUsd: 5_000_000,
  stopRequestedAt: null,
  stopRequestedByName: null,
  errorMessage: null,
};

describe("toAiDraftBatchView", () => {
  it("件数・使った量・費用の目安と上限・かかった時間を出す", () => {
    const view = toAiDraftBatchView(BATCH, new Date("2026-12-11T01:45:00Z"));
    expect(view).toMatchObject({
      statusLabel: "作成中",
      remainingCount: 28,
      inputTokens: "300,000",
      cost: "$1.23",
      costLimit: "$5.00",
      duration: "45分",
      sourceCount: 2,
      stalled: false,
      stopRequested: null,
    });
  });

  it("最後に進んでから30分より長くたっていれば、止まっている可能性を出す", () => {
    const view = toAiDraftBatchView(BATCH, new Date("2026-12-11T02:20:00Z"));
    expect(view.stalled).toBe(true);
    // 終わったものは出さない。
    expect(
      toAiDraftBatchView(
        {
          ...BATCH,
          status: "stopped",
          stopReason: "cost_limit",
          finishedAt: "2026-12-11T01:50:00Z",
        },
        new Date("2026-12-11T05:00:00Z")
      )
    ).toMatchObject({
      stalled: false,
      statusLabel: "止めた",
      stopReasonLabel: "費用の目安が上限に達した",
      duration: "50分",
    });
  });
});

describe("batchItemStatusLabel", () => {
  it("まだ作っていない議案は、実行中なら順番待ち、終わっていれば作らなかった", () => {
    expect(batchItemStatusLabel("pending", "running")).toBe("順番待ち");
    expect(batchItemStatusLabel("pending", "stopped")).toBe("作らなかった");
    expect(batchItemStatusLabel("succeeded", "succeeded")).toBe("下書きあり");
    expect(batchItemStatusLabel("skipped", "succeeded")).toBe("飛ばした");
  });
});

describe("batchStartConfirmation", () => {
  it("件数と費用の目安（1件の目安 × 件数）と上限を出す", () => {
    const confirmation = batchStartConfirmation({
      sessionName: "令和8年11月定例会",
      count: 40,
      costPerBillMicroUsd: 80_000,
      costLimitMicroUsd: 5_000_000,
      sourceCount: 3,
    });
    expect(confirmation?.title).toBe(
      "令和8年11月定例会の40件の議案の下書きを、AI に作らせますか"
    );
    expect(confirmation?.body[0]).toContain(
      "費用の目安は $3.20 です（1件 $0.0800 × 40件）"
    );
    expect(confirmation?.body[0]).toContain("$5.00 に達したら");
    expect(confirmation?.body.join("")).toContain("公開ページは変わりません");
  });

  it("選んでいなければ確認をはさまない", () => {
    expect(
      batchStartConfirmation({
        sessionName: "令和8年11月定例会",
        count: 0,
        costPerBillMicroUsd: 80_000,
        costLimitMicroUsd: 5_000_000,
        sourceCount: 1,
      })
    ).toBeNull();
  });
});
