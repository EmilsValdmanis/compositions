import type confetti from "canvas-confetti";
import { prepareWinSound, WIN_CELEBRATION_MS } from "#/game/audio/game-sounds";
import { colorScheme } from "#/lib/preferences";
import { shouldReduceMotion } from "#/lib/reduced-motion";

const LIGHT_THEME_COLORS = ["#0937ba", "#50bfff", "#ff5939", "#ffce4d", "#22ceae"];
const DARK_THEME_COLORS = ["#e5e6f3", "#ffbd53", "#78ccff", "#ff93a3", "#73e5bd"];

function celebrationColors() {
  return colorScheme.get().resolved === "dark" ? DARK_THEME_COLORS : LIGHT_THEME_COLORS;
}

// canvas-confetti advances at 60 ticks per second on a full-speed display.
const ticksFor = (ms: number) => Math.round(ms * 0.06);

function burst(fire: typeof confetti) {
  const defaults = {
    colors: celebrationColors(),
    origin: { y: 0.7 },
    ticks: ticksFor(WIN_CELEBRATION_MS),
  };
  for (const layer of [
    { particleCount: 50, spread: 26, startVelocity: 55 },
    { particleCount: 40, spread: 60 },
    { particleCount: 70, spread: 100, decay: 0.91, scalar: 0.8 },
    { particleCount: 20, spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 },
    { particleCount: 20, spread: 120, startVelocity: 45 },
  ]) {
    void fire({ ...defaults, ...layer });
  }
}

function stream(fire: typeof confetti) {
  const end = performance.now() + WIN_CELEBRATION_MS;
  const fireSides = (particleCount: number, remaining: number) => {
    const shared = {
      particleCount,
      colors: celebrationColors(),
      startVelocity: 42,
      spread: 48,
      ticks: Math.min(180, ticksFor(remaining)),
      gravity: 0.78,
      scalar: 0.9,
      zIndex: 110,
    };
    void fire({ ...shared, angle: 58, drift: 0.15, origin: { x: 0, y: 0.7 } });
    void fire({ ...shared, angle: 122, drift: -0.15, origin: { x: 1, y: 0.7 } });
  };

  fireSides(8, WIN_CELEBRATION_MS);
  return window.setInterval(() => {
    const remaining = end - performance.now();
    // Let the last flakes drift out instead of flashing a one-frame burst.
    if (remaining >= 200) fireSides(4, remaining);
  }, 110);
}

export async function celebrateWin({
  mode,
  gameOver,
  signal,
}: {
  mode: "stream" | "burst" | "sound";
  gameOver: boolean;
  signal: AbortSignal;
}) {
  // Prepare both effects during the reveal delay. Reduced motion only disables the particles.
  const play = prepareWinSound(gameOver, signal);
  const show = mode !== "sound" && !shouldReduceMotion();
  const [module] = await Promise.all([
    show ? import("canvas-confetti").catch(() => undefined) : undefined,
    new Promise((resolve) => window.setTimeout(resolve, mode === "stream" ? 260 : 250)),
  ]);
  if (signal.aborted) return;
  play?.();
  const fire = module?.default;
  if (!fire) return;

  const interval = mode === "stream" ? stream(fire) : undefined;
  if (mode === "burst") burst(fire);
  const stop = () => {
    window.clearTimeout(timer);
    window.clearInterval(interval);
    signal.removeEventListener("abort", stop);
    fire.reset();
  };
  const timer = window.setTimeout(stop, WIN_CELEBRATION_MS);
  signal.addEventListener("abort", stop, { once: true });
}
