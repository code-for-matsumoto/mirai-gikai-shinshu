import { Link } from "@void/react";
import { Menu, X } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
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

  return (
    <header className="border-b border-line">
      {/*
       * スマホの幅では、サイト名の右に「メニュー」のボタンを置き、押すと案内が
       * 下に開く。<details> で開閉するので、画面の JavaScript が動く前でも開ける。
       * 幅 sm 以上では、サイト名の右に、文字のリンクとして並べる。
       * 案内のリンクは2つの並び（スマホ用・sm 以上用）に書くが、幅に合わない方は
       * display: none で、読み上げとキーボードの操作からも外れる。
       */}
      <div className="relative mx-auto max-w-3xl px-4 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <Link
          href="/"
          className="flex min-h-11 w-fit shrink-0 items-center gap-2 whitespace-nowrap text-base font-bold min-[360px]:text-lg sm:min-h-0"
        >
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={32} height={32} />
          {SITE_NAME}
        </Link>
        <nav aria-label="サイト内の案内">
          {/*
           * 開閉のボタン（summary）だけを、サイト名の行の右端に重ねて置く。
           * <details> そのものは行の下にあり、開くと案内の分だけ下に伸びる
           * （本文に重ねない。重ねると、フォーカスを中に留める仕組みが要るため）。
           */}
          <details
            ref={menuRef}
            className="group sm:hidden"
            onKeyDown={closeMenuOnEscape}
          >
            <summary className="absolute top-3 right-4 flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-bold text-primary [&::-webkit-details-marker]:hidden">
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
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={closeMenu}
                    className="flex min-h-12 items-center px-1 font-bold text-primary underline-offset-4 hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
          <ul className="hidden flex-wrap justify-end gap-x-4 gap-y-1 text-sm sm:flex">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-primary underline-offset-4 hover:underline"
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
