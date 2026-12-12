/**
 * 公開する前に確かめる項目。管理画面の「公開」の操作に、チェックボックスで出す。
 * すべてにチェックしないと公開できない。チェックの状態は保存しない
 * （決めたこと B1。公開の履歴に、公開した人が残る）。
 *
 * 文は docs/shinshu/publish-checklist.md の「一覧」と同じにする。
 * どちらかを変えたら、もう片方も直す（publish-checklist.test.ts で照らし合わせる）。
 */
export const PUBLISH_CHECKLIST = [
  {
    number: 1,
    category: "事実",
    text: "議案の番号・件名・会期・結果が、県議会のページと合っている。",
  },
  {
    number: 2,
    category: "数字",
    text: "金額・日付・人数などの数字を、出典と1つずつ照らし合わせた。",
  },
  {
    number: 3,
    category: "事実",
    text: "審議中か結果が出たかに合った書き方になっている。",
  },
  {
    number: 4,
    category: "出典",
    text: "書いてあることには、どれも出典がある。",
  },
  {
    number: 5,
    category: "出典",
    text: "出典のリンクを開いて、目当ての資料が出ることを確かめた。",
  },
  {
    number: 6,
    category: "個人情報",
    text: "請願者などの私人の名前・住所・連絡先が入っていない。",
  },
  {
    number: 7,
    category: "写し",
    text: "県・県議会の文章を長く写していない。引用はかぎかっこで短い。",
  },
  {
    number: 8,
    category: "中立",
    text: "よい・わるいを決めつける語と、主語のない文がない。",
  },
  {
    number: 9,
    category: "中立",
    text: "意見が分かれた議案は、賛成と反対の両方の論点を出典つきで書いた。",
  },
  {
    number: 10,
    category: "表示",
    text: "スマホの幅で表示して、読みにくいところやはみ出しがない。",
  },
  {
    number: 11,
    category: "確かめた人",
    text: "下書きを直した人とは別の人が、この一覧を確かめた。",
  },
] as const;

/**
 * 確かめる項目の1つ。全体の一覧（PUBLISH_CHECKLIST）の項目と、AI インタビューのレポートだけで
 * 見る項目（INTERVIEW_REPORT_ONLY_CHECKLIST）の両方を表す。
 */
export type PublishChecklistItem = {
  readonly number: number;
  readonly category: string;
  readonly text: string;
};

/**
 * 解説のない議案（番号・件名・種類・結果・出典の基本情報だけ）を公開するときに見る項目の番号。
 * 文書の「解説のない議案を公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const BILL_ONLY_CHECKLIST_NUMBERS = [1, 3, 5] as const;

/** 議案の基本情報だけを公開するときに確かめる項目。 */
export const BILL_ONLY_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  PUBLISH_CHECKLIST.filter((item) =>
    (BILL_ONLY_CHECKLIST_NUMBERS as readonly number[]).includes(item.number)
  );

/**
 * 請願・陳情（受理番号・件名・結果・出典）を公開するときに見る項目の番号（#22）。
 * 議案の基本情報と同じ 1・3・5 に、件名に私人の名前が入っていないかを見る 6 を足す。
 * 文書の「請願・陳情を公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const PETITION_CHECKLIST_NUMBERS = [1, 3, 5, 6] as const;

/** 請願・陳情を公開するときに確かめる項目。 */
export const PETITION_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  PUBLISH_CHECKLIST.filter((item) =>
    (PETITION_CHECKLIST_NUMBERS as readonly number[]).includes(item.number)
  );

/**
 * 発言通告（会期・日・順位・議員・質問の項目の見出し・出典）を公開するときに見る項目の番号（#23）。
 * 1（県議会のページと合っている）・5（出典のリンク）・6（私人の名前が入っていない）。
 * 文書の「発言通告を公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const QUESTION_NOTICE_CHECKLIST_NUMBERS = [1, 5, 6] as const;

/** 発言通告を公開するときに確かめる項目。 */
export const QUESTION_NOTICE_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  PUBLISH_CHECKLIST.filter((item) =>
    (QUESTION_NOTICE_CHECKLIST_NUMBERS as readonly number[]).includes(
      item.number
    )
  );

/**
 * 当初予算（年度・時点・総額・分野ごとの金額・主な事業・出典）を公開するときに見る項目の番号（#37）。
 * 数字を出典と1つずつ照らし合わせる 2 を中心に、時点（案か議決後か）の 3、出典の 4・5、
 * 主な事業の説明を自分たちの言葉で書いたかの 7、決めつけない書き方の 8 を見る。
 * 文書の「当初予算を公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const BUDGET_CHECKLIST_NUMBERS = [1, 2, 3, 4, 5, 7, 8] as const;

/** 当初予算を公開するとき（公開している予算を保存し直すときも）に確かめる項目。 */
export const BUDGET_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  PUBLISH_CHECKLIST.filter((item) =>
    (BUDGET_CHECKLIST_NUMBERS as readonly number[]).includes(item.number)
  );

/**
 * 一般質問・代表質問の要約（項目ごとの「何を聞いたか」「だれ（役職）がどう答えたか」と、
 * 会議録の出典）を公開するときに見る項目の番号（#38）。
 * 1（読み替えて、質問した議員・答えた人の役職・日が会議録と合っている）・2（数字）・4（出典）・
 * 5（出典のリンク）・6（私人と県の職員の名前が入っていない）・7（写し）・8（中立）・11（別の人が確かめた）。
 * 文書の「質問の要約を公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const QUESTION_SUMMARY_CHECKLIST_NUMBERS = [
  1, 2, 4, 5, 6, 7, 8, 11,
] as const;

/** 質問の要約を公開するときに確かめる項目。 */
export const QUESTION_SUMMARY_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  PUBLISH_CHECKLIST.filter((item) =>
    (QUESTION_SUMMARY_CHECKLIST_NUMBERS as readonly number[]).includes(
      item.number
    )
  );

/**
 * AI インタビューの集計レポート（#89）を公開するときに、全体の一覧から見る項目の番号。
 * 6（私人の名前・住所・連絡先）・8（中立）・10（表示）・11（別の人が確かめた）。
 * 文書の「AI インタビューのレポートを公開するとき」と同じにする（publish-checklist.test.ts で照らし合わせる）。
 */
export const INTERVIEW_REPORT_CHECKLIST_NUMBERS = [6, 8, 10, 11] as const;

/**
 * AI インタビューのレポートだけで見る項目（全体の一覧の続きの番号）。解説などの公開には出さない。
 * 文は docs/shinshu/publish-checklist.md の「レポートだけで見る項目」の表と同じにする
 * （publish-checklist.test.ts で照らし合わせる）。
 */
export const INTERVIEW_REPORT_ONLY_CHECKLIST = [
  {
    number: 12,
    category: "写し",
    text: "回答の文をそのまま載せていない。どの声も言い換えてまとめた。",
  },
  {
    number: 13,
    category: "個人情報",
    text: "回答した人や、回答に出てくる人・団体がだれか分かることが書かれていない。",
  },
  {
    number: 14,
    category: "件数",
    text: "回答の件数・集めた期間・立場ごとの件数が、材料にした回答と合っている。",
  },
  {
    number: 15,
    category: "回答にないこと",
    text: "回答にないことを足していない。少ない声を、多い声のように書いていない。",
  },
] as const satisfies readonly PublishChecklistItem[];

/** AI インタビューのレポートを公開するとき（公開しているものを更新するときも）に確かめる項目。 */
export const INTERVIEW_REPORT_PUBLISH_CHECKLIST: readonly PublishChecklistItem[] =
  [
    ...PUBLISH_CHECKLIST.filter((item) =>
      (INTERVIEW_REPORT_CHECKLIST_NUMBERS as readonly number[]).includes(
        item.number
      )
    ),
    ...INTERVIEW_REPORT_ONLY_CHECKLIST,
  ];
