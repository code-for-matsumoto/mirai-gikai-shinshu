import { EXPLANATION_DETAILED_SWITCH_ID } from "../../shared/utils/explanation-level-switch.ts";

/*
 * ヘッダーに置く、解説の「くわしく」のスイッチ（本家と同じく、ヘッダーで切り替える）。
 * - オンにすると、議案のページの解説が「くわしく」になる。出し分けは CSS
 *   （html:has(#explanation-detailed:checked)）で行うので、Cookie を使わず、
 *   キャッシュしたページでも、画面の JavaScript が動く前でも切り替えられる
 * - 解説を出し分けるページ（data-explanation-levels を付けたものがあるページ。議案のページの
 *   解説と、注目の議案のカードを出すトップ）でだけ出す（本家と同じく、トップにも出す。
 *   2026-12-12 に運営者が決めた）
 * - 中身はふつうのチェックボックス（見た目だけスイッチにする）。role="switch" にすると
 *   aria-checked を書く必要があり、画面の JavaScript が動かないときに状態と食い違うため
 * - ヘッダーはページを移っても描き直されないので、選んだ状態は、読み込み直すまで
 *   ほかの議案のページでも続く
 */
export function ExplanationLevelSwitch() {
  return (
    <label className="hidden min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-1 text-xs font-bold text-ink min-[360px]:text-sm [body:has([data-explanation-levels])_&]:inline-flex">
      <input
        type="checkbox"
        id={EXPLANATION_DETAILED_SWITCH_ID}
        className="peer sr-only"
      />
      {/* 本家と同じく、幅の広い画面では長い名前にする。 */}
      <span>
        <span className="hidden lg:inline">解説をもっと</span>
        <span>くわしく</span>
      </span>
      {/* スイッチの見た目。状態は input が読み上げに伝えるので、ここは読み上げない。 */}
      <span
        aria-hidden="true"
        className="relative inline-block h-5 w-9 rounded-full bg-ink-muted transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-surface after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
      />
    </label>
  );
}
