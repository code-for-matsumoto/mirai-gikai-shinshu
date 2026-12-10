import type {
  PetitionChangeField,
  PetitionKind,
  PetitionPublishStatus,
  PetitionResult,
} from "../types/petition-values.ts";

/** 区分の表示名。 */
export const PETITION_KIND_LABELS: Record<PetitionKind, string> = {
  seigan: "請願",
  chinjo: "陳情",
};

/** 受理番号の頭に付く字。 */
export const PETITION_NUMBER_PREFIXES: Record<PetitionKind, string> = {
  seigan: "請",
  chinjo: "陳",
};

/** 審査の結果の表示名（県議会のページに出る語）。 */
export const PETITION_RESULT_LABELS: Record<PetitionResult, string> = {
  adopted: "採択",
  rejected: "不採択",
  continued: "継続審査",
  withdrawn: "取下げ",
  unfinished: "審議未了",
};

/** 結果がまだないときの表示。 */
export const PETITION_PENDING_LABEL = "審査中";

/** 公開の状態の表示名。 */
export const PETITION_PUBLISH_STATUS_LABELS: Record<
  PetitionPublishStatus,
  string
> = {
  draft: "下書き",
  published: "公開中",
};

/** 変更の候補の列の表示名。 */
export const PETITION_CHANGE_FIELD_LABELS: Record<PetitionChangeField, string> =
  {
    title: "件名",
    result: "審査の結果",
    decidedOn: "決まった日",
  };
