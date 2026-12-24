import { gameHaptics } from "./preferences";

// Milliseconds. Arrays alternate pulses and pauses.
const patterns = { pick: 8, place: 12, error: [16, 48, 16], turn: 22 };

// Never vibrate for another player's actions or a background tab.
export function hasHaptics() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function vibrate(pulse: keyof typeof patterns) {
  if (!hasHaptics() || document.hidden || gameHaptics.get().value !== "true") return;
  try {
    navigator.vibrate(patterns[pulse]);
  } catch {
    // Embedded browsers can expose the API but block it by permission policy.
  }
}

export function setGameHapticsEnabled(enabled: boolean) {
  if (gameHaptics.set(enabled ? "true" : "false") && enabled) vibrate("place");
}
