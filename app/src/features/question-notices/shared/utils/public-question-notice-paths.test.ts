import { describe, expect, it } from "vitest";
import {
  getPublicQuestionNoticeListPath,
  getPublicQuestionNoticePaths,
} from "./public-question-notice-paths.ts";

const session = { id: 3, kind: "regular" as const, year: 2026, month: 11 };

describe("getPublicQuestionNoticeListPath", () => {
  it("会期の slug から作る（DB の id は使わない）", () => {
    expect(getPublicQuestionNoticeListPath(session)).toBe(
      "/sessions/2026-11-regular/questions"
    );
  });
});

describe("getPublicQuestionNoticePaths", () => {
  it("会期のページ・発言通告のページ・議員のページを、重ならないように返す", () => {
    expect(
      getPublicQuestionNoticePaths(session, [
        "mihon-taro",
        null,
        "reiyama-hanako",
        "mihon-taro",
      ])
    ).toEqual([
      "/sessions/2026-11-regular",
      "/sessions/2026-11-regular/questions",
      "/members/mihon-taro",
      "/members/reiyama-hanako",
    ]);
  });
});
