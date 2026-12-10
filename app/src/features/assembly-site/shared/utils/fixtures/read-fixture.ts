import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * テスト用の HTML を読む。県議会サイトの実物から、テストに要る部分だけを
 * 切り出したもの（ファイルの先頭のコメントに元の URL がある）。
 */
export function readFixture(name: string): string {
  return readFileSync(join(import.meta.dirname, name), "utf8");
}

const SITE = "https://www.pref.nagano.lg.jp/gikai";

/** 切り出し元のページの URL。 */
export const FIXTURE_URLS = {
  sessionList: `${SITE}/chosa/teireikai/index.html`,
  r0811Session: `${SITE}/chosa/teireikai/houkoku/r811/index.html`,
  r0809Session: `${SITE}/chosa/teireikai/houkoku/r809/index.html`,
  r0806Session: `${SITE}/chosa/teireikai/houkoku/r806/index.html`,
  r0811Governor: `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`,
  r0811Member: `${SITE}/chosa/teireikai/houkoku/r811/giin.html`,
  r0811Schedule: `${SITE}/giji/teireikai/houkoku/r0811/kaiki0811.html`,
  r0809Governor: `${SITE}/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html`,
  r0809Member: `${SITE}/chosa/teireikai/houkoku/r809/giin.html`,
  r0809Committee: `${SITE}/chosa/teireikai/houkoku/r809/iinkai.html`,
  r0809Schedule: `${SITE}/giji/teireikai/houkoku/r0809/kaiki0809.html`,
  r0806Governor: `${SITE}/giji/teireikai/houkoku/r0806/tijiteisyutsugian0806.html`,
  r0806Member: `${SITE}/chosa/teireikai/houkoku/r806/giin.html`,
  r0811Petitions: `${SITE}/giji/teireikai/houkoku/r0811/seig0811.html`,
  r0809Petitions: `${SITE}/giji/teireikai/houkoku/r0809/seig0809.html`,
  r0806Petitions: `${SITE}/giji/teireikai/houkoku/r0806/seig0806.html`,
  r0811Questions: `${SITE}/chosa/teireikai/houkoku/r811/hatsugen.html`,
  r0809Questions: `${SITE}/chosa/teireikai/houkoku/r809/hatsugen.html`,
  r0806Questions: `${SITE}/chosa/teireikai/houkoku/r806/hatsugen.html`,
  rosterIndex: `${SITE}/gikai/giin/index.html`,
  factionRoster: `${SITE}/gikai/giin/toha.html`,
  districtRoster: `${SITE}/gikai/giin/senkyoku/index.html`,
  committeeRoster: `${SITE}/giji/giin/iinkai.html`,
} as const;
