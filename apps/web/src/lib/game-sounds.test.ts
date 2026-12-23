// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";
import { gameSounds } from "#/lib/preferences";

const tiks = { init: vi.fn(), toggle: vi.fn(), click: vi.fn() };
await vi.mock("@rexa-developer/tiks", () => ({ tiks }));
const { setGameSoundsEnabled, playGameSound } = await import("#/lib/game-sounds");

it("respects saved mute, plays switch feedback once, and silently follows other tabs", () => {
  const key = "compositions.game-sounds-enabled";
  localStorage.setItem(key, "false");
  const stop = gameSounds.subscribe(() => {});
  try {
    playGameSound("card-pickup");
    expect(tiks.click).not.toHaveBeenCalled();
    setGameSoundsEnabled(true);
    playGameSound("card-pickup");
    expect(localStorage.getItem(key)).toBe("true");
    expect(tiks.click).toHaveBeenCalledOnce();
    setGameSoundsEnabled(false);
    playGameSound("card-pickup");
    expect(localStorage.getItem(key)).toBe("false");
    expect(tiks.click).toHaveBeenCalledOnce();
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    playGameSound("card-pickup");
    expect(tiks.click).toHaveBeenCalledTimes(2);
    expect(tiks.toggle.mock.calls).toEqual([[true], [false]]);
  } finally {
    stop();
  }
});
