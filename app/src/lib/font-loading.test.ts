import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildFontWaitScript,
  FONT_PENDING_CLASS,
  FONT_WAIT_TIMEOUT_MS,
  WEB_FONT_FAMILY,
} from "./font-loading.ts";

type FakeConnection = { saveData?: boolean; effectiveType?: string };

/** スクリプトが触る分だけの、見せかけの document と navigator。 */
function createFakePage(options: {
  readyState: "loading" | "interactive" | "complete";
  /** CSS が届いていて、`@font-face` が分かっているか。 */
  stylesLoaded: boolean;
  /** `document.fonts.load()` が返すもの。 */
  load?: () => Promise<unknown[]>;
  withoutFontApi?: boolean;
  connection?: FakeConnection;
}) {
  const classes = new Set<string>();
  const loadCalls: Array<{ font: string; text: string }> = [];
  const fonts = {
    size: options.stylesLoaded ? 124 : 0,
    load: (font: string, text: string) => {
      loadCalls.push({ font, text });
      return options.load ? options.load() : new Promise<unknown[]>(() => {});
    },
  };
  const fakeDocument = {
    readyState: options.readyState,
    documentElement: {
      classList: {
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
      },
    },
    body: { textContent: "議案の一覧" },
    fonts: options.withoutFontApi ? undefined : fonts,
  };
  return {
    run() {
      new Function("document", "navigator", buildFontWaitScript())(
        fakeDocument,
        { connection: options.connection }
      );
    },
    isPending: () => classes.has(FONT_PENDING_CLASS),
    loadCalls,
    finishParsing() {
      fakeDocument.readyState = "interactive";
    },
    finishStyles() {
      fonts.size = 124;
    },
  };
}

describe("buildFontWaitScript", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("フォントがそろうまでクラスを付け、そろったら外す", async () => {
    let resolveLoad: (faces: unknown[]) => void = () => {};
    const page = createFakePage({
      readyState: "interactive",
      stylesLoaded: true,
      load: () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    });
    page.run();
    expect(page.isPending()).toBe(true);
    expect(page.loadCalls).toEqual([
      { font: `1em "${WEB_FONT_FAMILY}"`, text: "議案の一覧" },
    ]);

    resolveLoad([{}]);
    await vi.advanceTimersByTimeAsync(0);
    expect(page.isPending()).toBe(false);
  });

  it("HTML を読み終え、CSS が届くまでは、フォントを取りに行かない", async () => {
    const page = createFakePage({
      readyState: "loading",
      stylesLoaded: false,
      load: () => Promise.resolve([{}]),
    });
    page.run();
    await vi.advanceTimersByTimeAsync(100);
    expect(page.loadCalls).toEqual([]);

    // HTML を読み終えても、CSS がまだなら待つ（どのフォントが要るか分からない）。
    page.finishParsing();
    await vi.advanceTimersByTimeAsync(100);
    expect(page.loadCalls).toEqual([]);
    expect(page.isPending()).toBe(true);

    page.finishStyles();
    await vi.advanceTimersByTimeAsync(100);
    expect(page.loadCalls).toHaveLength(1);
    expect(page.isPending()).toBe(false);
  });

  it("フォントが届かなくても、上限の時間で出す", async () => {
    const page = createFakePage({
      readyState: "interactive",
      stylesLoaded: true,
    });
    page.run();
    await vi.advanceTimersByTimeAsync(FONT_WAIT_TIMEOUT_MS - 1);
    expect(page.isPending()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(page.isPending()).toBe(false);
  });

  it("CSS が届かないままでも、上限の時間で出し、そのあとは確かめ直さない", async () => {
    const page = createFakePage({
      readyState: "interactive",
      stylesLoaded: false,
    });
    page.run();
    await vi.advanceTimersByTimeAsync(FONT_WAIT_TIMEOUT_MS);
    expect(page.isPending()).toBe(false);

    page.finishStyles();
    await vi.advanceTimersByTimeAsync(1000);
    expect(page.loadCalls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("フォントを取り損ねたら、すぐに出す", async () => {
    const page = createFakePage({
      readyState: "interactive",
      stylesLoaded: true,
      load: () => Promise.reject(new Error("network")),
    });
    page.run();
    await vi.advanceTimersByTimeAsync(0);
    expect(page.isPending()).toBe(false);
  });

  it("フォントを調べる仕組みのないブラウザでは、何もしない", () => {
    const page = createFakePage({
      readyState: "loading",
      stylesLoaded: false,
      withoutFontApi: true,
    });
    page.run();
    expect(page.isPending()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each<FakeConnection>([
    { saveData: true, effectiveType: "4g" },
    { effectiveType: "3g" },
    { effectiveType: "2g" },
    { effectiveType: "slow-2g" },
  ])("通信を節約する設定・遅い回線（%o）では、隠さない", (connection) => {
    const page = createFakePage({
      readyState: "loading",
      stylesLoaded: false,
      connection,
    });
    page.run();
    expect(page.isPending()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("速い回線（4g）では、隠して待つ", () => {
    const page = createFakePage({
      readyState: "loading",
      stylesLoaded: false,
      connection: { saveData: false, effectiveType: "4g" },
    });
    page.run();
    expect(page.isPending()).toBe(true);
  });
});
