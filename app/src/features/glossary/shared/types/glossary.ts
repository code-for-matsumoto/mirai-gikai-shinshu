/** 用語集のページで、入門（県議会のしくみ）の節に付けるアンカー。 */
export const GLOSSARY_INTRO_ANCHOR = "shikumi";

/** 用語集の区分。ページではこの順に並べる。id は節のアンカーにも使う。 */
export const GLOSSARY_CATEGORIES = [
  {
    id: "numbers",
    label: "議案などの番号",
    lead: "議案や請願・陳情には、出したのがだれかによって、決まった形の番号が付きます。",
  },
  {
    id: "results",
    label: "議決の結果",
    lead: "議案や請願・陳情について、議会が出した結論を表す言葉です。",
  },
  {
    id: "system",
    label: "議会のしくみ",
    lead: "会議の種類や、議案を話し合う手順にかかわる言葉です。",
  },
] as const;

export type GlossaryCategoryId = (typeof GLOSSARY_CATEGORIES)[number]["id"];

/**
 * 番号の頭に付く字。知事提出の議案は頭に何も付かない（「第1号」）。
 * 報 = 専決処分の報告、議 = 議員提出、委 = 委員会提出、請 = 請願、陳 = 陳情。
 */
export type GlossaryNumberPrefix = "" | "報" | "議" | "委" | "請" | "陳";

export type GlossaryEntry = {
  /** ページ内のアンカー（/glossary#<slug>）。英小文字・数字・ハイフンだけ。 */
  slug: string;
  /** 見出しに出す語。 */
  term: string;
  /** 読みがな。 */
  reading: string;
  category: GlossaryCategoryId;
  /** 同じ意味で使われる別の言い方。語から引くときにも使う。 */
  aliases?: readonly string[];
  /** 番号の区分の語だけに付ける。「報第3号」のような番号から引くときに使う。 */
  numberPrefix?: GlossaryNumberPrefix;
  /** 解説。2〜4文。最初の1文で「何か」を言い切る。 */
  description: string;
  /** あわせて読むとよい語の slug。 */
  related?: readonly string[];
};
