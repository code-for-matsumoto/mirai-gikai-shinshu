import { GlossaryTerm } from "./glossary-term.tsx";

/*
 * 県議会のしくみの短い入門。用語集のページの最初に出す。
 * 文面は運営者が書き、PR のレビューで確かめる。
 * GlossaryTerm の term に渡す語は、用語集にあるものにする
 * （glossary-entries.test.ts で、このファイルを読んで確かめている）。
 */

const sectionClass = "space-y-2";
const headingClass = "text-base font-bold";

export function GlossaryIntro() {
  return (
    <div className="space-y-6">
      <section className={sectionClass} aria-labelledby="intro-sessions">
        <h3 id="intro-sessions" className={headingClass}>
          議会が開かれる時期
        </h3>
        <p>
          長野県議会は、毎年2月・6月・9月・11月に
          <GlossaryTerm term="定例会" />
          を開きます。このほか、急いで決めることがあるときは
          <GlossaryTerm term="臨時会" />
          が開かれます。どちらも知事が議員を集め、開いている期間（会期）は回ごとに決められます。
        </p>
      </section>

      <section className={sectionClass} aria-labelledby="intro-flow">
        <h3 id="intro-flow" className={headingClass}>
          議案が出てから決まるまで
        </h3>
        <p>
          定例会では、おおむね次の順に進みます。結論が出ないものは
          <GlossaryTerm term="継続審査" />
          となり、次の定例会以降に持ち越されます。
        </p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>
            知事・議員・委員会が
            <GlossaryTerm term="議案" />
            を出します。知事の議案の多くは、定例会の初日に
            <GlossaryTerm term="本会議" />
            で<GlossaryTerm term="上程" />
            され、知事が内容を説明します。
          </li>
          <li>
            数日後の本会議で、議員が
            <GlossaryTerm term="一般質問" />と
            <GlossaryTerm term="質疑" />
            を行います。質問する議員は、前もって
            <GlossaryTerm term="発言通告" />
            を出します。
          </li>
          <li>
            議案は、分野ごとの
            <GlossaryTerm term="常任委員会" />
            などに
            <GlossaryTerm term="付託" />
            され、委員会で詳しく調べて、賛成か反対かの結論を出します。
          </li>
          <li>
            最終日の本会議で、委員長が委員会の結論を報告し、
            <GlossaryTerm term="討論" />
            のあと
            <GlossaryTerm term="採決" />
            します。結果は
            <GlossaryTerm term="可決" />や
            <GlossaryTerm term="否決" />
            などの言葉で表されます。
          </li>
        </ol>
      </section>

      <section className={sectionClass} aria-labelledby="intro-committees">
        <h3 id="intro-committees" className={headingClass}>
          委員会に審査をまかせる理由
        </h3>
        <p>
          県の仕事は、福祉、教育、農業、道路など分野が広いため、議員全員で1つずつ細かく調べるのではなく、まず
          <GlossaryTerm term="委員会" />
          に<GlossaryTerm term="付託" />
          して、少ない人数で詳しく審査します。長野県議会には6つの
          <GlossaryTerm term="常任委員会" />
          があり、決算のように決まった問題を調べるときは
          <GlossaryTerm term="特別委員会" />
          が置かれます。本会議では、委員会の結論を聞いたうえで、議会としての結論を出します。
        </p>
      </section>

      <section className={sectionClass} aria-labelledby="intro-petitions">
        <h3 id="intro-petitions" className={headingClass}>
          請願と陳情のちがい
        </h3>
        <p>
          県政への要望は、だれでも文書で議会に出すことができます。議員の紹介を受けて出すものを
          <GlossaryTerm term="請願" />
          、紹介なしで出すものを
          <GlossaryTerm term="陳情" />
          といいます。どちらも委員会で審査され、本会議で
          <GlossaryTerm term="採択" />か
          <GlossaryTerm term="不採択" />
          かが決まります。長野県議会では、定例会の一般質問の初日の午後5時までに受け付けたものが、その定例会で審査されます。
        </p>
      </section>

      <section className={sectionClass} aria-labelledby="intro-senketsu">
        <h3 id="intro-senketsu" className={headingClass}>
          専決処分
        </h3>
        <p>
          本来は議会が決めることを、急ぐときなどに知事が先に決めることを
          <GlossaryTerm term="専決処分" />
          といいます。知事は、専決処分をしたことを議会に報告します（
          <GlossaryTerm term="報第N号" />
          ）。予算や県税条例の専決処分のように、議会の
          <GlossaryTerm term="承認" />
          を求めるものもあります。
        </p>
      </section>
    </div>
  );
}
