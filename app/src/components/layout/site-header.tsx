import { Link } from "@void/react";
import { Menu, X } from "lucide-react";
import { type FocusEvent, type KeyboardEvent, useEffect, useRef } from "react";
import { LOGO_MARK_PATH, SITE_NAME } from "#src/lib/site.ts";

const NAV_ITEMS = [
  { href: "/sessions", label: "定例会" },
  { href: "/budgets", label: "当初予算" },
  { href: "/themes", label: "テーマ" },
  { href: "/search", label: "検索" },
  { href: "/members", label: "議員・会派" },
  { href: "/glossary", label: "用語集" },
  { href: "/about", label: "このサイトについて" },
] as const;

export function SiteHeader() {
  const menuRef = useRef<HTMLDetailsElement>(null);

  // ヘッダーはページを移っても描き直されない（レイアウトは残る）ので、
  // 案内を選んだら、開いたメニューをこちらで閉じる。
  const closeMenu = () => {
    menuRef.current?.removeAttribute("open");
  };

  // Esc で閉じ、開閉のボタンにフォーカスを戻す。
  const closeMenuOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    const menu = menuRef.current;
    if (event.key !== "Escape" || !menu?.open) {
      return;
    }
    menu.removeAttribute("open");
    menu.querySelector("summary")?.focus();
  };

  // 案内は本文に重ねて開くので、Tab でフォーカスが案内の外（下に隠れた本文）へ
  // 出たら閉じる。ほかの窓に移っただけのとき（移った先がない）は閉じない。
  const closeMenuOnFocusLeave = (event: FocusEvent<HTMLDetailsElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !event.currentTarget.contains(next)) {
      closeMenu();
    }
  };

  // 案内の外を押したら閉じる。
  useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => {
      const menu = menuRef.current;
      if (
        menu?.open &&
        event.target instanceof Node &&
        !menu.contains(event.target)
      ) {
        menu.removeAttribute("open");
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
    };
  }, []);

  return (
    /*
     * 本家と同じく、角丸の白いヘッダーを地の上に浮かせ、画面の上に残す
     * （position: sticky。画面の JavaScript は使わない）。画面の高さが低いとき
     * （横向きのスマホ・大きく拡大したとき）は、本文の場所を狭めないよう残さない。
     */
    <header className="top-0 z-40 px-2 pt-3 min-[360px]:px-3 [@media(min-height:30rem)]:sticky">
      {/*
       * スマホとタブレットの幅では、サイト名の右に「メニュー」のボタンを置き、押すと案内が
       * ヘッダーの下に、本文に重なって開く。<details> で開閉するので、画面の
       * JavaScript が動く前でも開ける。
       * 幅 lg 以上では、サイト名の右に、文字のリンクとして並べる。
       * 案内のリンクは2つの並び（スマホ・タブレット用・lg 以上用）に書くが、幅に合わない方は
       * display: none で、読み上げとキーボードの操作からも外れる。
       */}
      <div className="relative mx-auto max-w-6xl rounded-2xl bg-surface px-3 py-2.5 shadow-sm min-[360px]:px-4 lg:flex lg:min-h-16 lg:items-center lg:justify-between lg:gap-4 lg:px-6">
        <Link
          href="/"
          className="flex min-h-11 w-fit shrink-0 items-center gap-1.5 whitespace-nowrap text-base font-bold min-[360px]:gap-2 min-[400px]:text-lg"
        >
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={32} height={32} />
          {SITE_NAME}
        </Link>
        <nav aria-label="サイト内の案内">
          {/*
           * 開閉のボタン（summary）は、サイト名の行の右端に重ねて置く。
           * 案内は、ヘッダーのすぐ下に、白いカードとして本文に重ねて出す
           * （本文を下に押し出さない）。画面を覆うダイアログではないので、
           * フォーカスを中に留めない。代わりに、外を押したとき・Tab で外へ
           * 出たとき・Esc・案内を選んだときに閉じる（画面の JavaScript が
           * 動かないときは、「メニュー」のボタンで閉じる）。
           * 開いた案内が画面より長くなるときは、案内の中だけを動かせる。
           */}
          <details
            ref={menuRef}
            className="group lg:hidden"
            onKeyDown={closeMenuOnEscape}
            onBlur={closeMenuOnFocusLeave}
          >
            <summary className="absolute top-2.5 right-3 flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line-strong px-2.5 text-sm font-bold text-ink min-[360px]:px-3.5 hover:bg-surface-muted [&::-webkit-details-marker]:hidden">
              {/* 幅 360 より狭い画面では、サイト名と重ならないよう、文字だけにする。 */}
              <span className="hidden min-[360px]:inline-flex">
                <Menu aria-hidden="true" className="size-5 group-open:hidden" />
                <X
                  aria-hidden="true"
                  className="hidden size-5 group-open:block"
                />
              </span>
              メニュー
            </summary>
            <ul className="absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-6rem)] divide-y divide-line overflow-y-auto rounded-2xl border border-line bg-surface px-4 py-1 shadow-lg">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={closeMenu}
                    className="flex min-h-12 items-center px-1 font-bold text-ink underline-offset-4 hover:text-primary hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
          <ul className="hidden flex-wrap justify-end gap-x-1 gap-y-1 text-sm font-bold lg:flex">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-ink hover:bg-surface-muted hover:text-primary"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
