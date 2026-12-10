import type { GlossaryEntry } from "../types/glossary.ts";

/*
 * 議会の用語の解説。文面は運営者が書き、PR のレビューで確かめてから載せる。
 * 県・県議会の文書や、ほかのサイトの文章を写さない。
 *
 * - 1つの語は2〜4文。最初の1文で「何か」を言い切る。中学生が読んで分かる言葉で書く
 * - 長野県議会に固有のこと（回数・名前・運用）は、県議会のサイトで確かめたものだけ書く
 * - 評価や意見を書かない
 *
 * 並びは、区分ごとにページに出す順。
 */
export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // --- 議案などの番号 ---
  {
    slug: "bango-dai",
    term: "第N号",
    reading: "だい〇ごう",
    category: "numbers",
    numberPrefix: "",
    aliases: ["知事提出議案"],
    description:
      "知事が県議会に出した議案に付く番号です。「第1号」「第2号」のように、頭に何も付かない形になります。予算、条例、契約、人事など、知事が出す議案はこの形の番号です。",
    related: ["gian", "bango-hodai"],
  },
  {
    slug: "bango-hodai",
    term: "報第N号",
    reading: "ほうだい〇ごう",
    category: "numbers",
    numberPrefix: "報",
    aliases: ["専決処分報告"],
    description:
      "知事が専決処分をしたことを、議会に報告する案件に付く番号です。「報」は報告の「報」です。予算や県税条例の専決処分のように議会の承認を求めるものと、損害賠償の額を決めたことなどを知らせるだけのものがあります。",
    related: ["senketsu-shobun", "shonin"],
  },
  {
    slug: "bango-gidai",
    term: "議第N号",
    reading: "ぎだい〇ごう",
    category: "numbers",
    numberPrefix: "議",
    aliases: ["議員提出議案"],
    description:
      "議員が出した議案に付く番号です。長野県議会では、国などに出す意見書の案が多く出されています。",
    related: ["ikensho", "ketsugi"],
  },
  {
    slug: "bango-idai",
    term: "委第N号",
    reading: "いだい〇ごう",
    category: "numbers",
    numberPrefix: "委",
    aliases: ["委員会提出議案"],
    description:
      "委員会が出した議案に付く番号です。常任委員会や特別委員会が、委員会としてまとめた意見書の案などを出します。",
    related: ["iinkai", "ikensho"],
  },
  {
    slug: "bango-seidai",
    term: "請第N号",
    reading: "せいだい〇ごう",
    category: "numbers",
    numberPrefix: "請",
    description:
      "議会が受け付けた請願に付く番号（受理番号）です。請願は、議員の紹介を受けて出す、県政への要望です。",
    related: ["seigan"],
  },
  {
    slug: "bango-chindai",
    term: "陳第N号",
    reading: "ちんだい〇ごう",
    category: "numbers",
    numberPrefix: "陳",
    description:
      "議会が受け付けた陳情に付く番号（受理番号）です。陳情は、議員の紹介がなくても出せる、県政への要望です。",
    related: ["chinjo"],
  },

  // --- 議決の結果 ---
  {
    slug: "kaketsu",
    term: "可決",
    reading: "かけつ",
    category: "results",
    description:
      "議案に賛成する議員が多く、議会がその案を認めることです。多くの議案は、出席した議員の過半数が賛成すると可決されます。予算や条例の案は、可決されることで、県がその内容を進められるようになります。",
    related: ["gen-an-kaketsu", "hiketsu", "saiketsu"],
  },
  {
    slug: "gen-an-kaketsu",
    term: "原案可決",
    reading: "げんあんかけつ",
    category: "results",
    description:
      "出された案を、手直しせずにそのまま可決することです。修正可決と区別するときに使う言い方です。長野県議会のサイトでは、議員や委員会が出した議案の結果を「原案可決」と書いています。",
    related: ["kaketsu", "shusei-kaketsu"],
  },
  {
    slug: "shusei-kaketsu",
    term: "修正可決",
    reading: "しゅうせいかけつ",
    category: "results",
    description:
      "出された案の一部を、議会が手直ししたうえで可決することです。議員が修正案を出し、その修正案と、手直ししなかった残りの部分の両方が可決されると、修正可決になります。",
    related: ["gen-an-kaketsu", "kaketsu"],
  },
  {
    slug: "hiketsu",
    term: "否決",
    reading: "ひけつ",
    category: "results",
    description:
      "議案に反対する議員が多く、議会がその案を認めないことです。否決された案は、そのままでは効力をもちません。",
    related: ["kaketsu", "saiketsu"],
  },
  {
    slug: "doi",
    term: "同意",
    reading: "どうい",
    category: "results",
    description:
      "知事が副知事や県の委員などを選ぶときに、議会がその人事を認めることです。法律で、議会の同意がなければ選べないと決まっている役職があります。",
    related: ["jinji-an"],
  },
  {
    slug: "shonin",
    term: "承認",
    reading: "しょうにん",
    category: "results",
    description:
      "知事が専決処分で決めたことを、議会があとから認めることです。長野県議会では、予算や県税条例の専決処分の報告が、承認するかどうかを決める対象になっています。承認されなくても、すでに決めたことの効力はなくなりませんが、知事は必要な対応をとって議会に報告します。",
    related: ["senketsu-shobun", "bango-hodai"],
  },
  {
    slug: "nintei",
    term: "認定",
    reading: "にんてい",
    category: "results",
    description:
      "県の1年間のお金の出入りの結果（決算）を、議会が確かめて認めることです。決算は決算特別委員会で調べたあと、本会議で認定するかどうかを決めます。認定されなくても、すでに使ったお金の支出が無効になるわけではありません。",
    related: ["kessan", "tokubetsu-iinkai"],
  },
  {
    slug: "saitaku",
    term: "採択",
    reading: "さいたく",
    category: "results",
    description:
      "請願や陳情の内容をもっともだと認め、議会として受け入れることです。採択された請願や陳情は、県の仕事に生かすよう、知事などに送られることがあります。長野県議会のサイトには、採択した請願の一部について、知事などがどう対応したかの報告が載っています。",
    related: ["fusaitaku", "seigan", "chinjo"],
  },
  {
    slug: "fusaitaku",
    term: "不採択",
    reading: "ふさいたく",
    category: "results",
    description:
      "請願や陳情の内容を、議会として受け入れないと決めることです。採択に賛成する議員が過半数に届かなかったときに、不採択になります。",
    related: ["saitaku", "seigan", "chinjo"],
  },
  {
    slug: "keizoku-shinsa",
    term: "継続審査",
    reading: "けいぞくしんさ",
    category: "results",
    description:
      "議案や請願・陳情について、その定例会では結論を出さず、次の定例会以降も審査を続けることです。継続審査にするかどうかも、議会が議決して決めます。長野県議会では、令和8年9月定例会に出された決算の認定が、継続審査になりました。請願や陳情では、いくつもの定例会にわたって継続審査が続くこともあります。",
    related: ["nintei", "teireikai"],
  },
  {
    slug: "torisage",
    term: "取下げ",
    reading: "とりさげ",
    category: "results",
    aliases: ["取り下げ"],
    description:
      "請願や陳情を出した人が、結論が出る前に、自分からそれを引っこめることです。取り下げられた請願や陳情は、採択か不採択かが決まらないまま終わります。長野県議会のサイトでは、請願・陳情の審査結果の欄に「取下げ」と書かれます。",
    related: ["seigan", "chinjo"],
  },
  {
    slug: "shingi-miryo",
    term: "審議未了",
    reading: "しんぎみりょう",
    category: "results",
    aliases: ["審査未了"],
    description:
      "議案や請願・陳情の審査が終わらないまま、結論が出ずに終わることです。継続審査になっていたものも、議員の任期が終わると、審議未了として終わります。長野県議会のサイトでは、請願・陳情の審査結果の欄に「審議未了」と書かれることがあります。",
    related: ["keizoku-shinsa", "seigan", "chinjo"],
  },

  // --- 議会のしくみ ---
  {
    slug: "teireikai",
    term: "定例会",
    reading: "ていれいかい",
    category: "system",
    description:
      "決まった時期に開かれる県議会のことです。長野県議会では、毎年2月・6月・9月・11月の4回開かれます。予算や条例など、県の大事な決めごとの多くは定例会で話し合われます。",
    related: ["rinjikai", "honkaigi"],
  },
  {
    slug: "rinjikai",
    term: "臨時会",
    reading: "りんじかい",
    category: "system",
    description:
      "定例会のほかに、必要があるときだけ開かれる県議会のことです。あらかじめ示された案件にかぎって話し合います。たとえば、急いで決める必要がある補正予算があるときに開かれます。",
    related: ["teireikai", "hosei-yosan"],
  },
  {
    slug: "honkaigi",
    term: "本会議",
    reading: "ほんかいぎ",
    category: "system",
    description:
      "議員全員が集まって開く会議です。議案などの最後の結論は、すべて本会議の採決で決まります。知事による議案の説明や、一般質問も本会議で行われます。",
    related: ["iinkai", "saiketsu"],
  },
  {
    slug: "iinkai",
    term: "委員会",
    reading: "いいんかい",
    category: "system",
    description:
      "議員が少ない人数に分かれて、議案などを詳しく調べる会議です。委員会では、議案の中身について県の担当者に質問したり話し合ったりして、賛成か反対かの結論を出します。委員会の結論は、本会議で委員長が報告します。",
    related: ["jonin-iinkai", "tokubetsu-iinkai", "futaku"],
  },
  {
    slug: "jonin-iinkai",
    term: "常任委員会",
    reading: "じょうにんいいんかい",
    category: "system",
    description:
      "県の仕事の分野ごとに、いつも置かれている委員会です。長野県議会には、総務企画警察、県民文化健康福祉、産業観光企業、農政林務、危機管理建設、環境文教の6つの常任委員会があります。議案は、その分野を受け持つ常任委員会で審査されます。",
    related: ["iinkai", "tokubetsu-iinkai", "futaku"],
  },
  {
    slug: "tokubetsu-iinkai",
    term: "特別委員会",
    reading: "とくべついいんかい",
    category: "system",
    description:
      "決まった問題を調べるために、議会の議決で特別に置かれる委員会です。長野県議会では、決算を調べる決算特別委員会などが置かれています。",
    related: ["iinkai", "jonin-iinkai", "nintei"],
  },
  {
    slug: "kaiha",
    term: "会派",
    reading: "かいは",
    category: "system",
    aliases: ["党派"],
    description:
      "考え方の近い議員が集まってつくるグループです。政党ごとにまとまる会派もあれば、政党とは別にまとまる会派もあります。代表質問は、会派を代表する議員が行います。長野県議会のサイトでは「党派」と書かれていることもあります。",
    related: ["daihyo-shitsumon"],
  },
  {
    slug: "gian",
    term: "議案",
    reading: "ぎあん",
    category: "system",
    description:
      "議会で話し合い、議決するために出される案です。知事、議員、委員会が出すことができ、だれが出したかによって番号の形が変わります。",
    related: ["bango-dai", "bango-gidai", "bango-idai"],
  },
  {
    slug: "jotei",
    term: "上程",
    reading: "じょうてい",
    category: "system",
    description:
      "議案を、本会議で話し合う対象として取り上げることです。長野県議会のサイトでは、知事が出した議案ごとに、上程された日と議決された日が書かれています。",
    related: ["gian", "honkaigi"],
  },
  {
    slug: "ippan-shitsumon",
    term: "一般質問",
    reading: "いっぱんしつもん",
    category: "system",
    description:
      "議員が本会議で、県の仕事全体について知事などに質問することです。県がいまどう取り組んでいるか、これからどうするのかを問いただします。長野県議会では、議案への質疑とあわせて「一般質問及び質疑」として行われます。",
    related: ["shitsugi", "daihyo-shitsumon", "hatsugen-tsukoku"],
  },
  {
    slug: "daihyo-shitsumon",
    term: "代表質問",
    reading: "だいひょうしつもん",
    category: "system",
    description:
      "会派を代表する議員が、会派としてまとめた質問をすることです。長野県議会では、ふつう2月定例会と、知事選挙のあとの定例会で行われます。",
    related: ["kaiha", "ippan-shitsumon"],
  },
  {
    slug: "hatsugen-tsukoku",
    term: "発言通告",
    reading: "はつげんつうこく",
    category: "system",
    description:
      "本会議で質問する議員が、何を質問するかを前もって議長に知らせることです。知事や県の職員は、この通告をもとに答えを準備します。長野県議会のサイトには、定例会ごとに発言通告の一覧が載ります。",
    related: ["ippan-shitsumon"],
  },
  {
    slug: "shitsugi",
    term: "質疑",
    reading: "しつぎ",
    category: "system",
    description:
      "議案について、分からない点や疑問をただすことです。県の仕事全体について問う一般質問とは、区別されます。",
    related: ["ippan-shitsumon"],
  },
  {
    slug: "futaku",
    term: "付託",
    reading: "ふたく",
    category: "system",
    description:
      "本会議から委員会に、議案などの審査をまかせることです。議案は、その分野を受け持つ委員会に付託され、委員会で詳しく調べてから本会議に戻ってきます。",
    related: ["iinkai", "jonin-iinkai"],
  },
  {
    slug: "toron",
    term: "討論",
    reading: "とうろん",
    category: "system",
    description:
      "採決の前に、議員が賛成か反対かの意見とその理由を述べることです。討論が終わると、採決に移ります。",
    related: ["saiketsu"],
  },
  {
    slug: "saiketsu",
    term: "採決",
    reading: "さいけつ",
    category: "system",
    aliases: ["表決"],
    description:
      "議案などに賛成か反対かを議員に問い、議会としての結論を出すことです。ふつうは出席した議員の過半数で決まり、賛成と反対が同じ数のときは議長が決めます。やり方には、簡易採決、起立採決、投票による採決があります。",
    related: ["kani-saiketsu", "kiritsu-saiketsu", "kimei-tohyo"],
  },
  {
    slug: "kani-saiketsu",
    term: "簡易採決",
    reading: "かんいさいけつ",
    category: "system",
    aliases: ["簡易表決"],
    description:
      "議長が「異議はありませんか」とたずね、異議が出なければ可決とする採決のやり方です。反対する議員がいないと見込まれる案件で使われます。長野県議会のサイトでは「簡易表決」という言葉が使われています。",
    related: ["saiketsu", "kiritsu-saiketsu"],
  },
  {
    slug: "kiritsu-saiketsu",
    term: "起立採決",
    reading: "きりつさいけつ",
    category: "system",
    aliases: ["起立表決"],
    description:
      "賛成の議員に立ってもらい、立った議員が多いかどうかで決める採決のやり方です。意見が分かれる議案で使われます。長野県議会のサイトでは「起立表決」という言葉が使われています。",
    related: ["saiketsu", "kani-saiketsu"],
  },
  {
    slug: "kimei-tohyo",
    term: "記名投票",
    reading: "きめいとうひょう",
    category: "system",
    description:
      "議員が自分の名前を書いた票で賛成か反対かを示す、投票による採決のやり方です。だれが賛成し、だれが反対したかが記録に残ります。",
    related: ["saiketsu", "kaigiroku"],
  },
  {
    slug: "kaigiroku",
    term: "会議録",
    reading: "かいぎろく",
    category: "system",
    description:
      "本会議や委員会で、だれが何を話したかを書き残した記録です。長野県議会の会議録は、県議会のサイトから読むことができます。",
    related: ["honkaigi", "iinkai"],
  },
  {
    slug: "jorei",
    term: "条例",
    reading: "じょうれい",
    category: "system",
    description:
      "県が、国の法律の範囲の中で定める、県のきまりです。条例をつくったり、変えたり、なくしたりするには、議会の議決が必要です。",
    related: ["gian", "kaketsu"],
  },
  {
    slug: "tosho-yosan",
    term: "当初予算",
    reading: "とうしょよさん",
    category: "system",
    description:
      "4月から始まる1年間（年度）の、県のお金の入りと使いみちの計画です。長野県議会では、2月定例会で話し合われます。",
    related: ["hosei-yosan", "kessan"],
  },
  {
    slug: "hosei-yosan",
    term: "補正予算",
    reading: "ほせいよさん",
    category: "system",
    description:
      "年度の途中で、当初予算に足したり、内容を変えたりするための予算です。災害への対応など、新しくお金が必要になったときに組まれます。",
    related: ["tosho-yosan", "rinjikai"],
  },
  {
    slug: "kessan",
    term: "決算",
    reading: "けっさん",
    category: "system",
    description:
      "1年間（年度）に、県が実際にいくら受け取り、いくら使ったかをまとめたものです。決算は議会に出され、認定するかどうかが決められます。",
    related: ["nintei", "tosho-yosan"],
  },
  {
    slug: "jiken-gian",
    term: "事件議案",
    reading: "じけんぎあん",
    category: "system",
    description:
      "予算や条例のほかに、議会の議決が必要だと法律などで決められている案件の議案です。ここでの「事件」は、犯罪ではなく「案件」という意味です。大きな工事の請負契約の締結、除雪車などの財産の取得、指定管理者の指定、損害賠償の額を決めることなどがあります。",
    related: ["gian", "bango-dai"],
  },
  {
    slug: "jinji-an",
    term: "人事案",
    reading: "じんじあん",
    category: "system",
    aliases: ["人事案件"],
    description:
      "知事が副知事や県の委員などを選ぶときに、議会の同意を求めて出す議案です。議会が同意すると、知事はその人を選ぶことができます。",
    related: ["doi"],
  },
  {
    slug: "senketsu-shobun",
    term: "専決処分",
    reading: "せんけつしょぶん",
    category: "system",
    description:
      "本来は議会の議決が必要なことを、知事が議会に代わって決めることです。議会を開くひまがないほど急ぐときや、一定の金額までの損害賠償のように議会があらかじめ知事に任せているときに行われます。知事は、専決処分をしたことを議会に報告します。",
    related: ["bango-hodai", "shonin"],
  },
  {
    slug: "ikensho",
    term: "意見書",
    reading: "いけんしょ",
    category: "system",
    description:
      "県議会が、国会や国の役所などに、県の利益にかかわることについて議会の意見を伝える文書です。議員や委員会が案を出し、本会議で可決されると、議長の名前で出されます。",
    related: ["bango-gidai", "bango-idai", "ketsugi"],
  },
  {
    slug: "ketsugi",
    term: "決議",
    reading: "けつぎ",
    category: "system",
    description:
      "議会としての考えや意思を示すために行う議決です。意見書と違って、決まった相手に出すものとはかぎりません。",
    related: ["ikensho", "bango-gidai"],
  },
  {
    slug: "seigan",
    term: "請願",
    reading: "せいがん",
    category: "system",
    description:
      "県政への要望を、議員の紹介を受けて議会に文書で出すことです。だれでも出すことができます。出された請願は委員会で審査され、本会議で採択か不採択かが決まります。",
    related: ["chinjo", "bango-seidai", "saitaku"],
  },
  {
    slug: "chinjo",
    term: "陳情",
    reading: "ちんじょう",
    category: "system",
    description:
      "県政への要望を、議員の紹介なしで議会に文書で出すことです。長野県議会では、陳情も請願と同じように委員会で審査され、採択か不採択かが決まります。",
    related: ["seigan", "bango-chindai", "saitaku"],
  },
];
