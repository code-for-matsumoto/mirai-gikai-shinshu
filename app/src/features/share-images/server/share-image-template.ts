import { html, raw } from "void/html";
import { SITE_NAME } from "#src/lib/site.ts";
import logoMarkSvg from "../../../../public/logo-mark.svg?raw";
import {
  SHARE_IMAGE_SIZE,
  type ShareImageCard,
} from "../shared/types/share-image-card.ts";
import { fitShareImageTitle } from "../shared/utils/fit-share-image-title.ts";

/*
 * 共有用の画像（1200×630）の HTML。void/image がブラウザで描いて PNG にする。
 *
 * 配色は globals.css のカラートークンと合わせる（画像の中では CSS の変数を
 * 読めないので、値を書く）。色を変えるときは、ここも合わせる。
 * 件名の行と文字の大きさは fitShareImageTitle が決め、ここでは並べるだけにする。
 */

const COLOR = {
  primary: "#274c8f",
  gradientFrom: "#3565b5",
  gradientTo: "#203d78",
  ink: "#18181b",
  surface: "#ffffff",
} as const;

/** 件名の行の高さ（文字の大きさに対する比）。fitShareImageTitle の規則と合わせる。 */
const TITLE_LINE_HEIGHT = 1.3;

/** 画面の下の山並み（ogp.png と同じ意匠）。 */
const MOUNTAINS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260" style="display: block;" viewBox="0 0 1200 260" aria-hidden="true"><path d="M0 170 180 60l190 130L600 20l230 150 140-90 230 150v30H0z" fill="#fff" fill-opacity=".10"/><path d="M0 230 260 120l200 110 250-140 260 160 230-90v100H0z" fill="#fff" fill-opacity=".10"/></svg>`;

export function shareImageTemplate(card: ShareImageCard) {
  const title = fitShareImageTitle(card.title);
  const lineHeight = Math.round(title.fontSize * TITLE_LINE_HEIGHT);
  return html`<div
    style="position: relative; width: ${SHARE_IMAGE_SIZE.width}px; height: ${SHARE_IMAGE_SIZE.height}px; overflow: hidden; background: linear-gradient(135deg, ${COLOR.gradientFrom}, ${COLOR.gradientTo}); color: ${COLOR.ink};"
  >
    <div style="position: absolute; left: 0; bottom: 0;">
      ${raw(MOUNTAINS_SVG)}
    </div>
    <div
      style="position: absolute; left: 48px; top: 48px; width: 1104px; height: 440px; padding: 48px 56px; border-radius: 28px; background: ${COLOR.surface}; display: flex; flex-direction: column;"
    >
      <div
        style="font-size: 30px; line-height: 42px; font-weight: 700; color: ${COLOR.primary}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"
      >
        ${card.eyebrow}
      </div>
      <div
        style="flex: 1; margin-top: 22px; display: flex; flex-direction: column; justify-content: center; font-size: ${title.fontSize}px; line-height: ${lineHeight}px; font-weight: 700;"
      >
        ${title.lines.map(
          // 行の幅は見積もりなので、万一はみ出したら「…」で切る（文字が欠けて見えないように）。
          (line) =>
            html`<div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${line}</div>`
        )}
      </div>
    </div>
    <div
      style="position: absolute; left: 56px; right: 56px; top: 488px; height: 142px; display: flex; align-items: center; justify-content: space-between; color: ${COLOR.surface};"
    >
      <div style="display: flex; align-items: center; gap: 20px;">
        <div style="width: 64px; height: 64px; border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.85);">
          ${raw(
            logoMarkSvg.replace(
              "<svg ",
              '<svg width="64" height="64" style="display: block;" '
            )
          )}
        </div>
        <div style="font-size: 36px; font-weight: 700;">${SITE_NAME}</div>
      </div>
      <div style="font-size: 24px; opacity: 0.9;">
        長野県議会の議案を、暮らしの視点で
      </div>
    </div>
  </div>`;
}
