import { defineHandler, defineHead } from "void";
import { getUser } from "void/auth";

export const revalidate = 0;

export const loader = defineHandler((c) => {
  if (getUser()) {
    return c.redirect("/admin");
  }
  return {};
});

export const head = defineHead(() => {
  return {
    title: "管理者ログイン",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
