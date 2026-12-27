import { useEffect } from "react";
import { m } from "#/paraglide/messages.js";

export function pageTitle(title: string) {
  return `${title} - ${m.app_name()}`;
}

// The router already owns a title element. Update it in place so browsers
// always see the prompt, including when a second title would be ignored.
export function useGameTitle(page: string, action?: "deal" | "turn") {
  const title = pageTitle(
    action ? "● " + (action === "deal" ? m.choose_deal() : m.your_turn()) : page,
  );
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      if (document.title === title) document.title = previous;
    };
  }, [title]);
}
