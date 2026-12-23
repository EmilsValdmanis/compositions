import { MotionConfigContext } from "motion/react";
import { use } from "react";
import { reducedMotion } from "#/lib/preferences";

const system =
  typeof window !== "undefined"
    ? window.matchMedia?.("(prefers-reduced-motion: reduce)")
    : undefined;

export function shouldReduceMotion() {
  return reducedMotion.get().value === "true" || system?.matches === true;
}

// The root MotionConfig shares one system listener across cards, counters and animations.
export function subscribeToReducedMotion(listener: () => void) {
  const unsubscribe = reducedMotion.subscribe(listener);
  system?.addEventListener("change", listener);
  return () => {
    system?.removeEventListener("change", listener);
    unsubscribe();
  };
}

export function useShouldReduceMotion() {
  return use(MotionConfigContext).reducedMotion === "always";
}
