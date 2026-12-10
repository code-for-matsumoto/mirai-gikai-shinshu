/**
 * フォームの入力（FormData の名前と値の組）を、ページの action に渡すオブジェクトにする。
 * JavaScript が動かないままフォームが送られたとき、Void はフォームの値を同じ形に読む。
 * 画面の JavaScript から送るときもこの形にして、どちらでも action が同じ値を受け取るようにする。
 * - `name` → 文字列（同じ名前が続けば、最後の値）
 * - `name[]` → 文字列の配列
 * - `rows[0][field]` → オブジェクトの配列
 */

type FormValue = string | FormValue[] | { [key: string]: FormValue };
export type FormObject = { [key: string]: FormValue };

const SEGMENT = /\[([^\]]*)\]/g;

function parseName(name: string): string[] {
  const head = name.split("[", 1)[0];
  const rest = [...name.slice(head.length).matchAll(SEGMENT)].map(
    (match) => match[1]
  );
  return [head, ...rest];
}

function isIndex(segment: string): boolean {
  return /^[0-9]+$/.test(segment);
}

type Container = FormValue[] | { [key: string]: FormValue };

function assign(container: Container, segments: string[], value: string): void {
  const [key, ...rest] = segments;
  if (rest.length === 0) {
    if (Array.isArray(container)) {
      if (key === "") {
        container.push(value);
      } else {
        container[Number(key)] = value;
      }
    } else {
      (container as Record<string, FormValue>)[key] = value;
    }
    return;
  }
  const next = rest[0];
  const wantsArray = next === "" || isIndex(next);
  const holder = container as Record<string, FormValue>;
  let child = holder[key];
  if (
    child === undefined ||
    typeof child === "string" ||
    Array.isArray(child) !== wantsArray
  ) {
    child = wantsArray ? [] : {};
    holder[key] = child;
  }
  assign(child as Container, rest, value);
}

/** 配列の抜けた位置（rows[0] と rows[2] だけがあるなど）を詰める。 */
function compact(value: FormValue): FormValue {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map(compact);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, compact(item)])
  );
}

export function formEntriesToObject(
  entries: Iterable<[string, FormDataEntryValue]>
): FormObject {
  const result: FormObject = {};
  for (const [name, value] of entries) {
    if (typeof value !== "string") {
      continue;
    }
    assign(result, parseName(name), value);
  }
  return compact(result) as FormObject;
}
