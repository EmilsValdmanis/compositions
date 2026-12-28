// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";
import { gameHaptics, gameSounds } from "./preferences";
import { setGameHapticsEnabled } from "./haptics";
import { playGameSound } from "#/game/audio/game-sounds";

it("keeps local touches independent from audio and filters remote actions and hidden tabs", () => {
  const stop = gameHaptics.subscribe(() => {});
  const vibrate = vi.fn();
  const previous = Object.getOwnPropertyDescriptor(navigator, "vibrate");
  const hidden = Object.getOwnPropertyDescriptor(document, "hidden");
  Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  try {
    gameSounds.set("false");
    setGameHapticsEnabled(false);
    playGameSound("card-pickup");
    expect(vibrate).not.toHaveBeenCalled();
    setGameHapticsEnabled(true);
    playGameSound("card-pickup");
    playGameSound("card-place", "room");
    playGameSound("turn-start", "room");
    playGameSound("invalid-action");
    expect(vibrate.mock.calls).toEqual([[12], [8], [22], [[16, 48, 16]]]);
    vibrate.mockImplementationOnce(() => {
      throw new DOMException("Permission denied", "NotAllowedError");
    });
    expect(() => playGameSound("card-place")).not.toThrow();
    expect(vibrate).toHaveBeenLastCalledWith(12);
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    playGameSound("turn-start", "room");
    expect(vibrate).toHaveBeenCalledTimes(5);
  } finally {
    if (previous) Object.defineProperty(navigator, "vibrate", previous);
    else Reflect.deleteProperty(navigator, "vibrate");
    if (hidden) Object.defineProperty(document, "hidden", hidden);
    else Reflect.deleteProperty(document, "hidden");
    gameSounds.set("true");
    stop();
  }
});
