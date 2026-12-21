import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";

import { focusSelector, isFocusMatch } from "@/lib/focus-targets";

const HIGHLIGHT = ["bg-warning-soft", "shadow-md", "transition-shadow", "duration-700"];
const POLL_MS = 200;
const MAX_TRIES = 100;
const HIGHLIGHT_MS = 5000;

export function useFocus() {
  const focus = useRouterState({
    select: (state) => (state.location.search as { focus?: string }).focus,
  });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!focus) {
      done.current = null;
      return;
    }
    const target = `${pathname}?${focus}`;
    if (done.current === target) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      const found = [...document.querySelectorAll<HTMLElement>(focusSelector(focus))].filter(
        (element) =>
          element.getClientRects().length > 0 && isFocusMatch(focus, element.dataset.createdAt),
      );
      if (!found.length && tries < MAX_TRIES) return;
      window.clearInterval(timer);
      if (!found.length) return;
      done.current = target;
      found[0].scrollIntoView({ behavior: "smooth", block: "center" });
      found.forEach((element) => element.classList.add(...HIGHLIGHT));
      window.setTimeout(
        () => found.forEach((element) => element.classList.remove(...HIGHLIGHT)),
        HIGHLIGHT_MS,
      );
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [focus, pathname]);
}
