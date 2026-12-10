import { kanaToRomaji } from "./kana-to-romaji.ts";

/**
 * 議員の見分け方と、公開ページの URL（/members/aoki-takashi）の決め方。
 *
 * - 版をまたいで同じ人かどうかは、氏名とふりがな（空白を除き、NFKC で正規化）の組で見る
 * - URL の slug は、ふりがなをローマ字にして「姓-名」にする。DB の id を使わないので、
 *   取り込みをやり直しても変わらない
 * - 一度決めた slug は、同じ人には次の版でも使う（前の版から引き継ぐ）
 * - 同じ読みの別の人がいたら、後から出た人に -2、-3 を付ける
 * - 改姓などで氏名が変わると、別の人として新しい slug になる（前の URL は使えなくなる）
 */

function normalizeName(text: string): string {
  return text.normalize("NFKC").replace(/\s/g, "");
}

/** 名簿どうしで同じ人を探すときの鍵（氏名だけ）。 */
export function nameKey(name: string): string {
  return normalizeName(name);
}

/** 版をまたいで同じ人を見分ける鍵（氏名とふりがな）。 */
export function memberIdentityKey(member: {
  familyName: string;
  givenName: string | null;
  familyNameKana: string;
  givenNameKana: string | null;
}): string {
  return `${normalizeName(`${member.familyName}${member.givenName ?? ""}`)}|${normalizeName(`${member.familyNameKana}${member.givenNameKana ?? ""}`)}`;
}

/** ふりがなから、slug のもと（「aoki-takashi」）を作る。ローマ字にできなければ member。 */
export function memberSlugBase(member: {
  familyNameKana: string;
  givenNameKana: string | null;
}): string {
  const parts = [member.familyNameKana, member.givenNameKana ?? ""]
    .map(kanaToRomaji)
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join("-") : "member";
}

/**
 * 議員に slug を割り当てる。known は前の版までの（鍵 → slug）。
 * 同じ鍵の人には known の slug を使い、新しい人には、ほかの人が使っていない slug を作る。
 */
export function assignMemberSlugs<
  T extends {
    identityKey: string;
    familyNameKana: string;
    givenNameKana: string | null;
  },
>(
  members: T[],
  known: { identityKey: string; slug: string }[]
): (T & { slug: string })[] {
  const slugByKey = new Map<string, string>();
  const usedSlugs = new Set<string>();
  for (const { identityKey, slug } of known) {
    if (!slugByKey.has(identityKey)) {
      slugByKey.set(identityKey, slug);
    }
    usedSlugs.add(slug);
  }
  const assigned = new Map<string, string>();
  for (const member of members) {
    const existing = slugByKey.get(member.identityKey);
    if (existing && !assigned.has(member.identityKey)) {
      assigned.set(member.identityKey, existing);
    }
  }
  return members.map((member) => {
    let slug = assigned.get(member.identityKey);
    if (!slug) {
      const base = memberSlugBase(member);
      slug = base;
      for (let suffix = 2; usedSlugs.has(slug); suffix += 1) {
        slug = `${base}-${suffix}`;
      }
      assigned.set(member.identityKey, slug);
    }
    usedSlugs.add(slug);
    return { ...member, slug };
  });
}
