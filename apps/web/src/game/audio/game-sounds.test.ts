// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";
import { gameSounds } from "#/lib/preferences";
import { listenForAudioGesture, playGameSound, setGameSoundsEnabled } from "./game-sounds";

vi.hoisted(() => vi.resetModules());

it("loads one recording on interaction, follows mute across tabs and plays local switch feedback once", async () => {
  const key = "compositions.game-sounds-enabled";
  localStorage.setItem(key, "false");
  const stop = gameSounds.subscribe(() => {});
  const start = vi.fn();
  const fetchAudio = vi.fn(async () => new Response(new ArrayBuffer(16)));
  const decode = vi.fn(async () => ({}));
  class TestAudio {
    state = "running";
    decodeAudioData = decode;
    createBufferSource() {
      return { playbackRate: { value: 1 }, connect: (target: unknown) => target, start };
    }
    createGain() {
      return { gain: { value: 0 }, connect: () => {} };
    }
  }
  vi.stubGlobal("AudioContext", TestAudio);
  vi.stubGlobal("fetch", fetchAudio);
  const unlock = listenForAudioGesture();
  try {
    document.dispatchEvent(new Event("pointerdown"));
    playGameSound("card-pickup");
    expect(fetchAudio).not.toHaveBeenCalled();
    setGameSoundsEnabled(true);
    document.dispatchEvent(new Event("keydown"));
    playGameSound("card-pickup");
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    expect(localStorage.getItem(key)).toBe("true");
    setGameSoundsEnabled(false);
    playGameSound("card-pickup");
    expect(localStorage.getItem(key)).toBe("false");
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(3));
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    playGameSound("card-pickup");
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(4));
    expect(start.mock.calls[0]).toEqual(start.mock.calls[2]);
    expect(start.mock.calls[1]).toEqual(start.mock.calls[3]);
    expect(start.mock.calls[0]).not.toEqual(start.mock.calls[1]);
    expect(fetchAudio).toHaveBeenCalledOnce();
    expect(decode).toHaveBeenCalledOnce();
  } finally {
    unlock?.();
    stop();
    vi.unstubAllGlobals();
  }
});
