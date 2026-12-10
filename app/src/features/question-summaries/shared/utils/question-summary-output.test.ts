import { describe, expect, it } from "vitest";
import {
  checkQuestionSummaryOutput,
  countQuestionSummaryWarnings,
  type QuestionSummaryOutput,
  toSummaryItems,
} from "./question-summary-output.ts";

// テストのために書いた、架空の会議録。
const MINUTES = [
  "○11番（見本太郎君）架空の峠道の拡幅について、県の考えを伺います。冬の通行止めが続いており、地元の不安が大きいと聞いております。",
  "○建設部長（例山花子君）架空の峠道の拡幅につきましては、来年度に測量を始め、5年以内の完成を目指してまいります。",
].join("\n");

const INPUT = {
  minutesText: MINUTES,
  noticeTopics: ["道路の整備について", "観光について"],
  speakerName: "見本 太郎",
};

function output(
  overrides: Partial<QuestionSummaryOutput["items"][number]> = {}
): QuestionSummaryOutput {
  return {
    items: [
      {
        heading: "峠道の拡幅",
        noticeTopicNumber: 1,
        question: "冬の通行止めが続く峠道を広げる考えを尋ねた。",
        answers: [
          {
            responder: "建設部長",
            answer: "来年度に測量を始め、5年以内に終えたいと答えた。",
          },
        ],
        excerpts: ["来年度に測量を始め、5年以内の完成を目指してまいります"],
        ...overrides,
      },
    ],
    gaps: ["  ", "工事費は答弁になかった"],
  };
}

describe("checkQuestionSummaryOutput", () => {
  it("通告の項目の番号を見出しに直し、抜き出しが会議録にあるかを確かめる", () => {
    const result = checkQuestionSummaryOutput(output(), INPUT);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.items).toHaveLength(1);
    const [item] = result.items;
    expect(item.noticeTopic).toBe("道路の整備について");
    expect(item.excerpts).toEqual([
      {
        text: "来年度に測量を始め、5年以内の完成を目指してまいります",
        found: true,
      },
    ]);
    expect(item.personalNames).toEqual([]);
    expect(item.copiedRun).toBeLessThan(15);
    expect(result.gaps).toEqual(["工事費は答弁になかった"]);
  });

  it("通告にない番号は、結びつけない", () => {
    for (const number of [0, 3, -1]) {
      const result = checkQuestionSummaryOutput(
        output({ noticeTopicNumber: number }),
        INPUT
      );
      expect(result.ok && result.items[0].noticeTopic).toBeNull();
    }
  });

  it("会議録にない抜き出しには印を付ける（失敗にはしない）", () => {
    const result = checkQuestionSummaryOutput(
      output({ excerpts: ["10年で完成させる"] }),
      INPUT
    );
    expect(result.ok && result.items[0].excerpts[0].found).toBe(false);
  });

  it("会議録の文を長く写していれば、続いた長さを残す", () => {
    const result = checkQuestionSummaryOutput(
      output({
        question:
          "架空の峠道の拡幅について、県の考えを伺います。冬の通行止めが続いており、地元の不安が大きいと聞いております。",
      }),
      INPUT
    );
    expect(result.ok && result.items[0].copiedRun).toBeGreaterThan(40);
  });

  it("答えた人の名前が入っていれば、名前を残す（質問した議員は数えない）", () => {
    const result = checkQuestionSummaryOutput(
      output({
        question: "見本太郎議員は、峠道を広げる考えを尋ねた。",
        answers: [{ responder: "例山部長", answer: "測量を始めると答えた。" }],
      }),
      INPUT
    );
    expect(result.ok && result.items[0].personalNames).toEqual(["例山花子"]);
  });

  it("形が違う・項目がない・空の欄・長すぎる欄は失敗にする（モデルの文は入れない）", () => {
    expect(checkQuestionSummaryOutput({ items: "x" }, INPUT)).toEqual({
      ok: false,
      problems: ["出力が決まった形になっていなかった"],
    });
    expect(
      checkQuestionSummaryOutput({ items: [], gaps: [] }, INPUT)
    ).toMatchObject({ ok: false, problems: ["項目が1つもなかった"] });
    const empty = checkQuestionSummaryOutput(output({ heading: " " }), INPUT);
    expect(empty).toMatchObject({
      ok: false,
      problems: ["項目1の見出しが空だった"],
    });
    const long = checkQuestionSummaryOutput(
      output({ question: "あ".repeat(301) }),
      INPUT
    );
    expect(long).toMatchObject({
      ok: false,
      problems: ["項目1の何を聞いたかが300文字を超えていた"],
    });
  });
});

describe("countQuestionSummaryWarnings と toSummaryItems", () => {
  it("確かめてほしい項目を数え、取り込むときは抜き出しと検査の結果を落とす", () => {
    const result = checkQuestionSummaryOutput(
      output({
        excerpts: [],
        answers: [{ responder: "例山部長", answer: "測量を始めると答えた。" }],
      }),
      INPUT
    );
    if (!result.ok) {
      throw new Error("検査に通るはず");
    }
    expect(countQuestionSummaryWarnings(result.items, 40)).toEqual({
      excerptNotFound: 1,
      copied: 0,
      withNames: 1,
    });
    expect(toSummaryItems(result.items)).toEqual([
      {
        heading: "峠道の拡幅",
        noticeTopic: "道路の整備について",
        question: "冬の通行止めが続く峠道を広げる考えを尋ねた。",
        answers: [{ responder: "例山部長", answer: "測量を始めると答えた。" }],
      },
    ]);
  });
});
