import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { PetitionResult } from "../types/petition-values.ts";

const SENTENCES: Record<PetitionResult, string> = {
  adopted: "議会が採択しました。",
  rejected: "議会が不採択としました。",
  continued: "次の定例会以降も審査を続ける（継続審査）と決まりました。",
  withdrawn: "出した人からの取下げが認められました。",
  unfinished: "審査が終わらないまま、結論が出ずに終わりました（審議未了）。",
};

/**
 * 請願・陳情のいまの状況を、1文で言う。評価をのせず、決まったことだけを書く。
 * 決まった日が分かれば、文の頭に付ける。
 */
export function describePetitionResult(petition: {
  result: PetitionResult | null;
  decidedOn: string | null;
}): string {
  if (petition.result === null) {
    return "まだ審査の結果は出ていません。委員会で審査され、本会議で結果が決まります。";
  }
  const sentence = SENTENCES[petition.result];
  return petition.decidedOn
    ? `${formatJapaneseDate(petition.decidedOn)}に、${sentence}`
    : sentence;
}
