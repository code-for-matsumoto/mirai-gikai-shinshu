/**
 * テスト用の、小さな XML の読み取り（整形式でなければ例外を投げる）。
 * 組み立てた XML（フィードなど）を、もう一度読み直して確かめるのに使う。
 * XML 宣言・要素・属性・文字・定義済みの実体参照と文字参照だけを読む。
 * DOCTYPE・CDATA・処理命令（宣言を除く）・コメントは、使っていないので読まずに失敗にする。
 */

export type XmlElement = {
  name: string;
  attributes: Record<string, string>;
  children: (XmlElement | string)[];
};

const NAME = /^[A-Za-z_][A-Za-z0-9._:-]*/;
const PREDEFINED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function isXmlChar(codePoint: number): boolean {
  return (
    codePoint === 0x9 ||
    codePoint === 0xa ||
    codePoint === 0xd ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

function decodeReferences(raw: string, where: string): string {
  if (raw.includes("<")) {
    throw new Error(`${where} に < がある`);
  }
  return raw.replace(/&([^;]*);|&/g, (match, body: string | undefined) => {
    if (body === undefined) {
      throw new Error(`${where} に実体参照でない & がある`);
    }
    if (body in PREDEFINED_ENTITIES) {
      return PREDEFINED_ENTITIES[body];
    }
    const numeric = /^#(?:x([0-9A-Fa-f]+)|([0-9]+))$/.exec(body);
    if (!numeric) {
      throw new Error(`${where} に読めない実体参照 ${match} がある`);
    }
    const codePoint = numeric[1]
      ? Number.parseInt(numeric[1], 16)
      : Number.parseInt(numeric[2], 10);
    if (!isXmlChar(codePoint)) {
      throw new Error(`${where} に XML で使えない文字の参照 ${match} がある`);
    }
    return String.fromCodePoint(codePoint);
  });
}

/** XML を読み、根の要素を返す。整形式でなければ例外を投げる。 */
export function parseXml(xml: string): XmlElement {
  for (const char of xml) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (!isXmlChar(codePoint)) {
      throw new Error(
        `XML で使えない文字 U+${codePoint.toString(16).toUpperCase()} がある`
      );
    }
  }
  let position = 0;
  const rest = () => xml.slice(position);
  const skipSpaces = () => {
    const match = /^\s*/.exec(rest());
    position += match ? match[0].length : 0;
  };

  const declaration = /^<\?xml\s[^?]*\?>/.exec(xml);
  if (declaration) {
    position = declaration[0].length;
  }

  const stack: XmlElement[] = [];
  let root: XmlElement | null = null;

  while (position < xml.length) {
    if (stack.length === 0) {
      skipSpaces();
      if (position >= xml.length) {
        break;
      }
      if (root) {
        throw new Error("根の要素のあとに、ほかのものがある");
      }
    }
    const current = rest();
    if (current.startsWith("</")) {
      const match = /^<\/([^\s>]+)\s*>/.exec(current);
      const open = stack.pop();
      if (!match || !open || open.name !== match[1]) {
        throw new Error(`閉じタグが合わない: ${current.slice(0, 30)}`);
      }
      position += match[0].length;
      if (stack.length === 0) {
        root = open;
      }
      continue;
    }
    if (current.startsWith("<")) {
      const nameMatch = NAME.exec(current.slice(1));
      if (!nameMatch) {
        throw new Error(`要素の名前を読めない: ${current.slice(0, 30)}`);
      }
      const element: XmlElement = {
        name: nameMatch[0],
        attributes: {},
        children: [],
      };
      position += 1 + nameMatch[0].length;
      for (;;) {
        const beforeSpaces = position;
        skipSpaces();
        const tail = rest();
        if (tail.startsWith("/>") || tail.startsWith(">")) {
          break;
        }
        if (position === beforeSpaces) {
          throw new Error(`属性の前に空白がない: ${tail.slice(0, 30)}`);
        }
        const attribute =
          /^([A-Za-z_][A-Za-z0-9._:-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(tail);
        if (!attribute) {
          throw new Error(`属性を読めない: ${tail.slice(0, 30)}`);
        }
        if (attribute[1] in element.attributes) {
          throw new Error(`属性 ${attribute[1]} が2つある`);
        }
        element.attributes[attribute[1]] = decodeReferences(
          attribute[3] ?? attribute[4] ?? "",
          `属性 ${attribute[1]}`
        );
        position += attribute[0].length;
      }
      const parent = stack.at(-1);
      parent?.children.push(element);
      if (rest().startsWith("/>")) {
        position += 2;
        if (!parent) {
          root = element;
        }
      } else {
        position += 1;
        stack.push(element);
      }
      continue;
    }
    const open = stack.at(-1);
    if (!open) {
      throw new Error(`要素の外に文字がある: ${current.slice(0, 30)}`);
    }
    const end = current.indexOf("<");
    const raw = end === -1 ? current : current.slice(0, end);
    open.children.push(decodeReferences(raw, `<${open.name}> の中身`));
    position += raw.length;
  }

  if (stack.length > 0) {
    throw new Error(`閉じていない要素がある: ${stack.at(-1)?.name}`);
  }
  if (!root) {
    throw new Error("根の要素がない");
  }
  return root;
}

/** 子の要素のうち、名前が合うもの。 */
export function childElements(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter(
    (child): child is XmlElement =>
      typeof child !== "string" && child.name === name
  );
}

/** 要素の中の文字（子の要素の文字も含む）。 */
export function textContent(element: XmlElement): string {
  return element.children
    .map((child) => (typeof child === "string" ? child : textContent(child)))
    .join("");
}
