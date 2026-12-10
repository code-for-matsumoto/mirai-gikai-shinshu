import { describe, expect, it } from "vitest";
import type { QuestionNoticeEntry } from "../types/question-notice-content.ts";
import {
  decideQuestionNoticeSnapshot,
  hashQuestionNotices,
} from "./decide-question-notice-snapshot.ts";

const ENTRY: QuestionNoticeEntry = {
  kind: "general",
  speakingOn: "2026-12-01",
  speakingOrder: 1,
  speakerName: "見本 太郎",
  speakerKana: "みほん たろう",
  factionLabel: "見本会",
  topics: ["見本の項目について"],
};

describe("hashQuestionNotices", () => {
  it("同じ内容なら同じ値、項目が1つ違えば違う値", async () => {
    const a = await hashQuestionNotices([ENTRY]);
    expect(await hashQuestionNotices([{ ...ENTRY }])).toBe(a);
    expect(
      await hashQuestionNotices([{ ...ENTRY, topics: ["別の項目について"] }])
    ).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("decideQuestionNoticeSnapshot", () => {
  it("版がなければ、下書きを作る", () => {
    expect(decideQuestionNoticeSnapshot("h1", [])).toEqual({
      action: "create",
      staleDraftId: null,
    });
  });

  it("下書きと同じなら、下書きを確かめたことにする", () => {
    expect(
      decideQuestionNoticeSnapshot("h1", [
        { id: 2, status: "draft", contentHash: "h1" },
        { id: 1, status: "published", contentHash: "h0" },
      ])
    ).toEqual({ action: "draft_unchanged", snapshotId: 2, staleDraftId: null });
  });

  it("公開している版と同じなら、その版を確かめたことにし、違う下書きは消す", () => {
    expect(
      decideQuestionNoticeSnapshot("h0", [
        { id: 2, status: "draft", contentHash: "h1" },
        { id: 1, status: "published", contentHash: "h0" },
      ])
    ).toEqual({ action: "unchanged", snapshotId: 1, staleDraftId: 2 });
  });

  it("「公開しない」とした版と同じなら、下書きを作らない", () => {
    expect(
      decideQuestionNoticeSnapshot("h2", [
        { id: 3, status: "discarded", contentHash: "h2" },
        { id: 1, status: "published", contentHash: "h0" },
      ])
    ).toEqual({
      action: "discarded_before",
      snapshotId: 3,
      staleDraftId: null,
    });
  });

  it("非公開に戻した版や、前に公開していた版と同じでも、下書きを作る", () => {
    expect(
      decideQuestionNoticeSnapshot("h0", [
        { id: 2, status: "withdrawn", contentHash: "h0" },
        { id: 1, status: "superseded", contentHash: "h0" },
      ])
    ).toEqual({ action: "create", staleDraftId: null });
  });

  it("違う内容なら、前の下書きを消して新しい下書きを作る", () => {
    expect(
      decideQuestionNoticeSnapshot("h3", [
        { id: 2, status: "draft", contentHash: "h1" },
      ])
    ).toEqual({ action: "create", staleDraftId: 2 });
  });
});
