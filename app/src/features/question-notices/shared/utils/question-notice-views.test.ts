import { describe, expect, it } from "vitest";
import {
  diffQuestionNotices,
  groupQuestionNoticesByDay,
  type QuestionNoticeItem,
  questionDayAnchor,
} from "./question-notice-views.ts";

function item(
  overrides: Partial<QuestionNoticeItem> &
    Pick<QuestionNoticeItem, "speakerName">
): QuestionNoticeItem {
  return {
    kind: "general",
    speakingOn: "2026-12-03",
    speakingOrder: 1,
    speakerKana: "",
    factionLabel: null,
    memberSlug: null,
    topics: [],
    ...overrides,
  };
}

describe("groupQuestionNoticesByDay", () => {
  it("日の古い順・代表質問が先・発言順位の順に並べる", () => {
    const days = groupQuestionNoticesByDay([
      item({ speakerName: "C", speakingOn: "2026-12-04", speakingOrder: 1 }),
      item({ speakerName: "B", speakingOrder: 2 }),
      item({ speakerName: "A", speakingOrder: 1 }),
      item({
        speakerName: "R",
        kind: "representative",
        speakingOn: "2026-12-03",
        speakingOrder: 3,
      }),
    ]);
    expect(
      days.map((day) => ({
        date: day.date,
        groups: day.groups.map((group) => [
          group.kind,
          group.items.map((notice) => notice.speakerName),
        ]),
      }))
    ).toEqual([
      {
        date: "2026-12-03",
        groups: [
          ["representative", ["R"]],
          ["general", ["A", "B"]],
        ],
      },
      { date: "2026-12-04", groups: [["general", ["C"]]] },
    ]);
  });

  it("通告がなければ空", () => {
    expect(groupQuestionNoticesByDay([])).toEqual([]);
  });
});

describe("questionDayAnchor", () => {
  it("日付から見出しの id を作る", () => {
    expect(questionDayAnchor("2026-12-01")).toBe("day-2026-12-01");
  });
});

describe("diffQuestionNotices", () => {
  const base = {
    kind: "general" as const,
    speakingOn: "2026-12-03",
    speakingOrder: 1,
    speakerName: "見本 太郎",
    speakerKey: "見本太郎|みほんたろう",
    topics: ["県の財政について", "道路について"],
  };

  it("同じなら違いはない", () => {
    expect(diffQuestionNotices([base], [{ ...base }])).toEqual([]);
  });

  it("追加・削除・日や順位の変更・項目の変更を文にする", () => {
    const other = {
      ...base,
      speakingOrder: 2,
      speakerName: "例山 花子",
      speakerKey: "例山花子|れいやまはなこ",
      topics: ["森林について"],
    };
    const added = {
      ...base,
      speakingOrder: 3,
      speakerName: "試田 一郎",
      speakerKey: "試田一郎|ためしだいちろう",
      topics: ["観光について"],
    };
    expect(
      diffQuestionNotices(
        [base, other],
        [
          {
            ...base,
            speakingOn: "2026-12-04",
            topics: ["県の財政について", "医療について"],
          },
          added,
        ]
      )
    ).toEqual([
      "日・順位の変更: 一般質問 12月3日 1番 見本 太郎 → 一般質問 12月4日 1番 見本 太郎",
      "質問の項目の変更: 一般質問 12月4日 1番 見本 太郎（＋「医療について」、−「道路について」）",
      "追加: 一般質問 12月3日 3番 試田 一郎",
      "削除: 一般質問 12月3日 2番 例山 花子",
    ]);
  });

  it("項目の並びだけが変わったことも知らせる", () => {
    expect(
      diffQuestionNotices(
        [base],
        [{ ...base, topics: [...base.topics].reverse() }]
      )
    ).toEqual(["質問の項目の並びの変更: 一般質問 12月3日 1番 見本 太郎"]);
  });
});
