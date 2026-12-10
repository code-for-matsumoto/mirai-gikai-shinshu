import { defineConfig } from "void/config";

export default defineConfig({
  head: {
    titleTemplate: "%s | みらい議会＠長野県",
    htmlAttrs: { lang: "ja" },
    meta: [
      { charset: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ],
  },
  routing: {
    typedRoutes: true,
  },
  worker: {
    compatibility_date: "2026-03-24",
  },
});
