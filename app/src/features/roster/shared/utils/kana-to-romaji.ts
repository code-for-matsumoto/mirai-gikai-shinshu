/**
 * ひらがな・カタカナを、URL に使えるローマ字（小文字の a〜z）にする。
 * 議員のページの URL（/members/aoki-takashi）に使う。読みやすさのための目安で、
 * 正しい表記の決まり（パスポートのヘボン式など）には合わせていない。
 * - 長音（おお・ー）は、そのまま母音を重ねる（「おおい」→ ooi、「ぐれーと」→ gureeto）
 * - 「ん」は n、促音（っ）は次の子音を重ねる（「ち」の前は t）
 * - かなでない文字は捨てる
 */

// biome-ignore format: 五十音の表として並べる
const BASE: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ゐ: "i", ゑ: "e", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};

/** 「き」+「ゃ」のような組み合わせ。 */
// biome-ignore format: 表として並べる
const DIGRAPHS: Record<string, string> = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  しゃ: "sha", しゅ: "shu", しぇ: "she", しょ: "sho",
  ちゃ: "cha", ちゅ: "chu", ちぇ: "che", ちょ: "cho",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  じゃ: "ja", じゅ: "ju", じぇ: "je", じょ: "jo",
  ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo",
  てぃ: "ti", でぃ: "di", うぃ: "wi", うぇ: "we", うぉ: "wo",
  ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo",
};

/** カタカナをひらがなにする（ヴ・長音記号はそのまま）。 */
function toHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );
}

export function kanaToRomaji(kana: string): string {
  const text = toHiragana(kana.normalize("NFKC"));
  let result = "";
  let doubleNext = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "っ") {
      doubleNext = true;
      continue;
    }
    if (char === "ー" || char === "-") {
      const lastVowel = /[aeiou]$/.exec(result);
      if (lastVowel) {
        result += lastVowel[0];
      }
      continue;
    }
    const pair = DIGRAPHS[text.slice(index, index + 2)];
    const romaji = pair ?? BASE[char];
    if (!romaji) {
      doubleNext = false;
      continue;
    }
    if (pair) {
      index += 1;
    }
    if (doubleNext) {
      result += romaji.startsWith("ch") ? "t" : romaji[0];
      doubleNext = false;
    }
    result += romaji;
  }
  return result;
}
