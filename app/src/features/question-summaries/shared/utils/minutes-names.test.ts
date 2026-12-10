import { describe, expect, it } from "vitest";
import {
  extractMinutesSpeakerNames,
  findPersonalNames,
  normalizeName,
} from "./minutes-names.ts";

// 会議録の形をまねた、架空の文。
const MINUTES = [
  "○議長（模擬議長男君）次に、見本太郎議員。",
  "〔11番見本太郎君登壇〕",
  "○11番（見本 太郎君）架空の道路について伺います。",
  "○知事（架空 一郎君）お答えします。",
  "○健康福祉部長（例山花子君）お答えいたします。",
].join("\n");

describe("normalizeName", () => {
  it("全角・半角と空白の違いをなくす", () => {
    expect(normalizeName("見本　太郎")).toBe("見本太郎");
    expect(normalizeName("ﾐﾎﾝ 太郎")).toBe("ミホン太郎");
  });
});

describe("extractMinutesSpeakerNames", () => {
  it("発言の始まりの（氏名君）から名前を読み、重ねずに返す", () => {
    expect(extractMinutesSpeakerNames(MINUTES)).toEqual([
      "模擬議長男",
      "見本太郎",
      "架空一郎",
      "例山花子",
    ]);
  });

  it("発言の印がなければ空", () => {
    expect(extractMinutesSpeakerNames("架空の文です。")).toEqual([]);
  });
});

describe("findPersonalNames", () => {
  const names = extractMinutesSpeakerNames(MINUTES);

  it("氏名がそのまま入っていれば数える", () => {
    expect(findPersonalNames("例山花子部長が答えた", names)).toEqual([
      "例山花子",
    ]);
  });

  it("姓に役職が続いていれば数える", () => {
    expect(findPersonalNames("架空知事は、検討すると答えた", names)).toEqual([
      "架空一郎",
    ]);
  });

  it("役職だけなら数えない", () => {
    expect(
      findPersonalNames("知事は、検討すると答えた。健康福祉部長は", names)
    ).toEqual([]);
  });

  it("除く名前（質問した議員）は数えない", () => {
    expect(
      findPersonalNames("見本太郎議員が尋ねた", names, ["見本 太郎"])
    ).toEqual([]);
  });
});
