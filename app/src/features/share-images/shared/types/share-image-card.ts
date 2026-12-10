/**
 * 共有用の画像（og:image）に載せる中身。ページの種類（議案・会期・テーマ）に
 * よらず、この形にそろえてから画像にする。
 *
 * 議決の結果のように、あとで変わる値は入れない。SNS は画像を長く持ち続けるので、
 * 変わったあとも、古い画像が誤りにならないようにする。
 */
export type ShareImageCard = {
  /** 件名の上に小さく出す行（「令和8年11月定例会　第1号」など）。 */
  eyebrow: string;
  /** 大きく出す件名。長ければ fitShareImageTitle で縮め、省略する。 */
  title: string;
};

/** 共有用の画像の大きさ。og:image:width・og:image:height にも使う。 */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;
