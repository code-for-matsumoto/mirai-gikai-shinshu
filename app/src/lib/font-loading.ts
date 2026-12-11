/**
 * Web フォント（Noto Sans JP）が届くまで、ページを出さずに待つための設定。
 *
 * フォントは `font-display: swap` で配っているので、何もしないと、まず端末の
 * フォントで描かれ、届いたところから Noto Sans JP に替わる。そのときに文字が
 * ちらつくので、最初の表示では、ページに出てくる文字の分のフォントが届くまで
 * `<body>` を隠す。
 *
 * - 隠すのは、`<head>` のスクリプトが `<html>` にクラスを付けている間だけ
 *   （`globals.css` の `html.fonts-pending body`）。スクリプトが動かなければ
 *   クラスは付かないので、画面の JavaScript が動かないときは、これまでどおり
 *   すぐに出る。
 * - 届かない・遅いときは、`FONT_WAIT_TIMEOUT_MS` で打ち切って出す。そのあとは、
 *   これまでどおり端末のフォントで描かれ、届いたところから替わる。
 * - ブラウザがフォントを持っていれば（2回目から）、待つ時間はほとんどない。
 */

/** `<html>` に付けるクラス。`globals.css` の同じ名前と合わせる。 */
export const FONT_PENDING_CLASS = "fonts-pending";

/** `globals.css` の `--font-sans` の先頭と合わせる。 */
export const WEB_FONT_FAMILY = "Noto Sans JP Variable";

/** フォントを待つ長さの上限（ミリ秒）。白い画面のまま待たせてよい最長の時間。 */
export const FONT_WAIT_TIMEOUT_MS = 2000;

/** フォントを取りに行けるようになったかを確かめ直す間隔（ミリ秒）。 */
const FONT_WAIT_POLL_MS = 30;

/**
 * `<head>` に置くスクリプト。`void.config.ts` の `head.script` に渡す。
 *
 * ページの文字（`<body>` の textContent）を `document.fonts.load()` に渡すと、
 * ブラウザは、その文字に要るフォントのファイル（文字の範囲ごとに分かれている）
 * だけを取りに行き、そろったら知らせる。
 *
 * 取りに行けるのは、HTML を最後まで読み（文字が分かる）、CSS が届いた
 * （`@font-face` が分かる。`document.fonts.size` が 0 でなくなる）あと。
 * そうなるまで、短い間隔で確かめ直す。`DOMContentLoaded` を待たないのは、
 * それが画面の JavaScript の読み込みのあとに来て、遅い回線では上限の時間を
 * 超えるため。
 *
 * 通信を節約する設定のとき・回線が遅いと分かっているとき（対応している
 * ブラウザだけ）は、待っても上限の時間で打ち切ることになるので、初めから
 * 隠さない。
 */
export function buildFontWaitScript(): string {
  const className = JSON.stringify(FONT_PENDING_CLASS);
  const font = JSON.stringify(`1em "${WEB_FONT_FAMILY}"`);
  return `(function(){
var d=document,root=d.documentElement,c=navigator.connection;
if(!d.fonts||!d.fonts.load){return}
if(c&&(c.saveData||/(^|-)[23]g$/.test(c.effectiveType||""))){return}
root.classList.add(${className});
var shown=false;
function show(){if(shown){return}shown=true;root.classList.remove(${className})}
setTimeout(show,${FONT_WAIT_TIMEOUT_MS});
function load(){
if(shown){return}
if(d.readyState==="loading"||!d.body||d.fonts.size===0){setTimeout(load,${FONT_WAIT_POLL_MS});return}
try{d.fonts.load(${font},d.body.textContent||"").then(show,show)}catch(e){show()}
}
load();
})();`;
}
