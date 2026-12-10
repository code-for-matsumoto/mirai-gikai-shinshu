import {
  loadBillPage,
  loadSessionPage,
} from "#src/features/bills/server/services/public-bill-pages.ts";
import { findThemeBySlug } from "#src/features/themes/server/repositories/theme-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type { ShareImageCard } from "../../shared/types/share-image-card.ts";
import {
  billShareImageCard,
  sessionShareImageCard,
  themeShareImageCard,
} from "../../shared/utils/share-image-cards.ts";

/*
 * 共有用の画像の中身を、公開ページと同じ読み出しから作る。
 * ページが 404 になるもの（下書きの議案・ない議案・公開した議案がない会期）は
 * null を返し、画像も 404 にする。下書きの件名が画像から漏れないようにするため。
 */

export async function loadBillShareImageCard(
  db: Database,
  sessionSlug: string,
  billSlug: string,
  today: string
): Promise<ShareImageCard | null> {
  const page = await loadBillPage(db, sessionSlug, billSlug, today);
  return page ? billShareImageCard(page.session, page.bill) : null;
}

export async function loadSessionShareImageCard(
  db: Database,
  sessionSlug: string,
  today: string
): Promise<ShareImageCard | null> {
  const page = await loadSessionPage(
    db,
    sessionSlug,
    { kind: null, result: null },
    today
  );
  return page ? sessionShareImageCard(page.session) : null;
}

/** テーマのページの画像。ないテーマなら null（ページと同じく 404）。 */
export async function loadThemeShareImageCard(
  db: Database,
  themeSlug: string
): Promise<ShareImageCard | null> {
  const theme = await findThemeBySlug(db, themeSlug);
  return theme ? themeShareImageCard(theme) : null;
}
