// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import { colorScheme, reducedMotion } from "#/lib/preferences";
import * as sound from "#/game/audio/game-sounds";

const fire = Object.assign(vi.fn(), { reset: vi.fn() });
await vi.mock("canvas-confetti", () => ({ default: fire }));

const play = vi.fn();
const { celebrateWin } = await import("./confetti");

const LIGHT_THEME_COLORS = ["#0937ba", "#50bfff", "#ff5939", "#ffce4d", "#22ceae"];
const DARK_THEME_COLORS = ["#e5e6f3", "#ffbd53", "#78ccff", "#ff93a3", "#73e5bd"];

describe("celebration confetti", () => {
  let controller: AbortController;
  const start = (mode: "stream" | "burst" | "sound") =>
    celebrateWin({ mode, gameOver: mode === "stream", signal: controller.signal });

  beforeEach(() => {
    vi.useFakeTimers();
    controller = new AbortController();
    fire.mockClear();
    fire.reset.mockClear();
    play.mockClear();
    vi.spyOn(sound, "prepareWinSound").mockReturnValue(play);
    colorScheme.set("light");
  });

  afterEach(() => {
    controller.abort();
    colorScheme.set("system");
    reducedMotion.set("false");
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each(["light", "dark"] as const)(
    "uses contrasting flakes for the %s round burst",
    async (theme) => {
      colorScheme.set(theme);
      const started = start("burst");
      await vi.advanceTimersByTimeAsync(250);
      await started;
      expect(play).toHaveBeenCalledOnce();
      expect(fire).toHaveBeenCalledTimes(5);
      for (const [options] of fire.mock.calls) {
        expect(options.colors).toEqual(theme === "dark" ? DARK_THEME_COLORS : LIGHT_THEME_COLORS);
      }
    },
  );

  it("starts the sound with the first side burst and stops the entire stream at the end of the clip", async () => {
    const started = start("stream");
    await vi.advanceTimersByTimeAsync(259);
    expect(play).not.toHaveBeenCalled();
    expect(fire).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await started;
    expect(play).toHaveBeenCalledOnce();
    expect(fire).toHaveBeenCalledTimes(2);
    expect(fire.mock.calls[0]![0].colors).toEqual(LIGHT_THEME_COLORS);
    await vi.advanceTimersByTimeAsync(sound.WIN_CELEBRATION_MS - 1);
    expect(fire.mock.calls.length).toBeGreaterThan(2);
    expect(fire.reset).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fire.reset).toHaveBeenCalledOnce();
    fire.mockClear();
    await vi.advanceTimersByTimeAsync(500);
    expect(fire).not.toHaveBeenCalled();
    expect(play).toHaveBeenCalledOnce();
  });

  it("cancels a skipped reveal before either effect starts", async () => {
    const started = start("stream");
    controller.abort();
    await vi.advanceTimersByTimeAsync(300);
    await started;
    expect(play).not.toHaveBeenCalled();
    expect(fire).not.toHaveBeenCalled();
  });

  it("stops a running stream immediately and only resets it once", async () => {
    const started = start("stream");
    await vi.advanceTimersByTimeAsync(260);
    await started;
    controller.abort();
    expect(fire.reset).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(sound.WIN_CELEBRATION_MS);
    expect(fire).toHaveBeenCalledTimes(2);
    expect(fire.reset).toHaveBeenCalledOnce();
  });

  it.each(["burst", "sound"] as const)(
    "keeps the %s cue when particles are disabled",
    async (mode) => {
      reducedMotion.set(mode === "burst" ? "true" : "false");
      const started = start(mode);
      await vi.advanceTimersByTimeAsync(250);
      await started;
      expect(play).toHaveBeenCalledOnce();
      expect(fire).not.toHaveBeenCalled();
    },
  );
});
