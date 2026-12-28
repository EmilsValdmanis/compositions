// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";
import { listenForAudioGesture, playGameSound } from "./game-sounds";
import { gameSounds } from "#/lib/preferences";

vi.hoisted(() => vi.resetModules());

it("recovers audio on return and retries on a gesture when automatic resume is blocked", async () => {
  const start = vi.fn();
  const decode = vi.fn(async () => ({}));
  const contexts: TestAudio[] = [];
  class TestAudio {
    state = "running";
    currentTime = 0;
    close = vi.fn(async () => {
      this.state = "closed";
    });
    constructor() {
      contexts.push(this);
    }
    resume = vi.fn(async () => {
      this.state = "running";
    });
    decodeAudioData = decode;
    createBufferSource() {
      return { playbackRate: { value: 1 }, connect: (target: unknown) => target, start };
    }
    createGain() {
      return { gain: { value: 0 }, connect: () => {} };
    }
  }
  vi.stubGlobal("AudioContext", TestAudio);
  vi.stubGlobal("fetch", async () => new Response(new ArrayBuffer(16)));
  const stop = gameSounds.subscribe(() => {});
  const unlisten = listenForAudioGesture();
  const hidden = Object.getOwnPropertyDescriptor(document, "hidden");
  function setHidden(value: boolean) {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }
  try {
    setHidden(false);
    window.dispatchEvent(new Event("pageshow"));
    expect(contexts).toHaveLength(0);
    document.dispatchEvent(new Event("pointerdown"));
    await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
    const audio = contexts[0]!;
    audio.state = "suspended";
    setHidden(true);
    expect(audio.resume).not.toHaveBeenCalled();
    setHidden(false);
    expect(audio.resume).toHaveBeenCalledOnce();

    audio.state = "interrupted";
    audio.resume.mockRejectedValueOnce(new DOMException("Gesture required", "NotAllowedError"));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    expect(audio.resume).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event("touchend"));
    expect(audio.resume).toHaveBeenCalledTimes(3);
    expect(start).not.toHaveBeenCalled();
    playGameSound("turn-start", "room");
    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce());

    audio.state = "closed";
    gameSounds.set("false");
    window.dispatchEvent(new Event("focus"));
    expect(contexts).toHaveLength(1);
    gameSounds.set("true");
    window.dispatchEvent(new Event("focus"));
    expect(contexts).toHaveLength(2);
    playGameSound("card-place");
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    expect(decode).toHaveBeenCalledOnce();

    const replacement = contexts[1]!;
    setHidden(true);
    vi.useFakeTimers();
    setHidden(false);
    replacement.currentTime += 0.3;
    await vi.advanceTimersByTimeAsync(500);
    expect(replacement.close).not.toHaveBeenCalled();
    setHidden(true);
    setHidden(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(replacement.close).toHaveBeenCalledOnce();
    expect(contexts).toHaveLength(3);
    expect(decode).toHaveBeenCalledOnce();

    unlisten?.();
    const last = contexts[2]!;
    last.state = "suspended";
    setHidden(false);
    document.dispatchEvent(new Event("keydown"));
    expect(last.resume).not.toHaveBeenCalled();
  } finally {
    unlisten?.();
    vi.useRealTimers();
    stop();
    if (hidden) Object.defineProperty(document, "hidden", hidden);
    else Reflect.deleteProperty(document, "hidden");
    vi.unstubAllGlobals();
  }
});
