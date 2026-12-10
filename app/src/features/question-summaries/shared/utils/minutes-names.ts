/*
 * 会議録の発言者の名前を読み、要約の文に名前が入っていないかを確かめる。
 *
 * 長野県議会の会議録では、発言の始まりが「○11番（見本太郎君）」「○知事（架空一郎君）」
 * 「○健康福祉部長（例山花子君）」の形で書かれ、登壇の行も「〔知事架空一郎君登壇〕」になる。
 * 要約では、答えた人を役職で書き（「知事」「健康福祉部長」）、県の職員の名前を書かない
 * （編集の基準）。質問した議員の名前は、発言通告のとおりに出すので数えない。
 */

/** 名前の形をそろえる（全角・半角と空白の違いを無視する）。 */
export function normalizeName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, "");
}

/** 発言の始まりの「（氏名君）」。氏名は2〜10文字。 */
const SPEAKER_MARK =
  /[○〇◯]\s*[^（(\n]{1,30}[（(]\s*([^）)\s]{2,10}(?:\s+[^）)\s]{1,10})?)\s*君\s*[）)]/g;

/** 会議録の本文から、発言者の名前を読む（重ねない・出てきた順）。 */
export function extractMinutesSpeakerNames(minutesText: string): string[] {
  const names = new Set<string>();
  for (const match of minutesText.normalize("NFKC").matchAll(SPEAKER_MARK)) {
    const name = normalizeName(match[1]);
    if (name.length >= 2) {
      names.add(name);
    }
  }
  return [...names];
}

/** 名前のあとに続くと、その人を指していると分かる語（「架空知事」「例山部長」）。 */
const TITLE_AFTER_SURNAME =
  /^(?:知事|副知事|教育長|本部長|部長|局長|課長|委員長|議長|副議長|管理者|監|次長|氏|さん|君|議員)/;

/**
 * 文の中に入っている、会議録の発言者の名前（exclude の名前を除く）。
 * 氏名がそのまま入っているか、氏名の頭の2文字（姓のつもり）に役職などが続いているものを数える。
 * 姓の長さは分からないので、頭の2文字で見る（1文字の姓・3文字の姓は見落とすことがある）。
 */
export function findPersonalNames(
  text: string,
  names: readonly string[],
  exclude: readonly string[] = []
): string[] {
  const haystack = normalizeName(text);
  const excluded = new Set(exclude.map(normalizeName));
  const found: string[] = [];
  for (const name of names) {
    if (excluded.has(name)) {
      continue;
    }
    if (haystack.includes(name)) {
      found.push(name);
      continue;
    }
    const surname = name.slice(0, 2);
    let index = haystack.indexOf(surname);
    while (index >= 0) {
      if (TITLE_AFTER_SURNAME.test(haystack.slice(index + surname.length))) {
        found.push(name);
        break;
      }
      index = haystack.indexOf(surname, index + 1);
    }
  }
  return found;
}
