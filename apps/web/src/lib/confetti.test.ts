// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import { colorScheme } from "#/lib/preferences";

const { fireConfettiMock } = vi.hoisted(() => ({
  fireConfettiMock: vi.fn(),
}));

await vi.mock("canvas-confetti", () => ({
  default: fireConfettiMock,
}));

const { fireCelebrationConfetti, fireStreamingCelebrationConfetti } =
  await import("#/lib/confetti");

const LIGHT_THEME_COLORS = ["#0937ba", "#50bfff", "#ff5939", "#ffce4d", "#22ceae"];
const DARK_THEME_COLORS = ["#e5e6f3", "#ffbd53", "#78ccff", "#ff93a3", "#73e5bd"];

describe("celebration confetti themes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fireConfettiMock.mockClear();
    colorScheme.set("system");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses contrasting ocean and coral flakes in light mode", async () => {
    colorScheme.set("light");

    await fireCelebrationConfetti();

    expect(fireConfettiMock).toHaveBeenCalledTimes(5);
    for (const [options] of fireConfettiMock.mock.calls) {
      expect(options.colors).toEqual(LIGHT_THEME_COLORS);
      expect(options.colors).not.toContain("#f4fbff");
    }
  });

  it("keeps bright flakes for contrast in dark mode", async () => {
    colorScheme.set("dark");

    await fireCelebrationConfetti();

    for (const [options] of fireConfettiMock.mock.calls) {
      expect(options.colors).toEqual(DARK_THEME_COLORS);
    }
  });

  it("uses the resolved theme for the side-streaming celebration", async () => {
    colorScheme.set("light");

    await fireStreamingCelebrationConfetti({ durationMs: 500 });

    expect(fireConfettiMock).toHaveBeenCalledTimes(2);
    for (const [options] of fireConfettiMock.mock.calls) {
      expect(options.colors).toEqual(LIGHT_THEME_COLORS);
    }

    await vi.advanceTimersByTimeAsync(500);
  });
});
