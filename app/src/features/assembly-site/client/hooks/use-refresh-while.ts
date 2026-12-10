import { useRouter } from "@void/react";
import { useEffect } from "react";

/**
 * active の間、intervalMs ごとにページの loader を読み直す（取り込みの実行中の表示のため）。
 * タブが見えていないときは読み直さない。
 */
export function useRefreshWhile(active: boolean, intervalMs = 5000): void {
  const router = useRouter();
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void router.refresh({ preserveScroll: true, preserveState: true });
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs, router]);
}
