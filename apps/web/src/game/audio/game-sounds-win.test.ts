// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";
import { gameSounds } from "#/lib/preferences";
import { prepareWinSound, WIN_CELEBRATION_MS } from "./game-sounds";

vi.hoisted(() => vi.resetModules());

it("includes recorded sound through the last part of the confetti", async () => {
  const file = Bun.file(`${import.meta.dir}/../../../public/tide/effects.wav`);
  const wav = Buffer.from(await file.arrayBuffer());
  const bytesPerSecond = wav.readUInt32LE(28);
  const data = wav.indexOf("data") + 8;
  const end = data + Math.round((2.4 + WIN_CELEBRATION_MS / 1_000) * bytesPerSecond);
  expect(wav.length).toBeGreaterThanOrEqual(end);
  // Extending a short recording with silence would pass a duration check.
  const tail = wav.subarray(end - bytesPerSecond / 5, end);
  expect(tail.some((byte) => byte !== 0)).toBe(true);
});

it("plays the full winner recording only at the burst and fades on skip or mute", async () => {
  const start = vi.fn();
  const stop = vi.fn();
  const fade = vi.fn();
  const decode = vi.fn(async () => ({}));
  const source = {
    playbackRate: { value: 0 },
    connect: (target: unknown) => target,
    start,
    stop,
    onended: undefined as (() => void) | undefined,
  };
  class TestAudio {
    state = "running";
    currentTime = 1;
    decodeAudioData = decode;
    createBufferSource = () => source;
    createGain = () => ({ gain: { value: 0, setTargetAtTime: fade }, connect: () => {} });
  }
  vi.stubGlobal("AudioContext", TestAudio);
  vi.stubGlobal("fetch", async () => new Response(new ArrayBuffer(16)));
  const controller = new AbortController();
  try {
    // Missing the first burst must never result in a delayed, unrelated cue.
    prepareWinSound(false, controller.signal)?.();
    const play = prepareWinSound(true, controller.signal);
    await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
    expect(start).not.toHaveBeenCalled();
    play?.();
    expect(start).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledWith(0, 2.4, WIN_CELEBRATION_MS / 1000);
    expect(source.playbackRate.value).toBe(1);
    controller.abort();
    expect(fade).toHaveBeenCalledWith(0, 1, 0.008);
    expect(stop).toHaveBeenCalledWith(1.04);
    source.onended?.();

    const reveal = new AbortController();
    const next = prepareWinSound(false, reveal.signal);
    await new Promise((resolve) => setTimeout(resolve, 0));
    next?.();
    expect(start).toHaveBeenCalledTimes(2);
    gameSounds.set("false");
    expect(stop).toHaveBeenCalledTimes(2);
    source.onended?.();
    expect(prepareWinSound(true, reveal.signal)).toBeUndefined();
    reveal.abort();
    expect(stop).toHaveBeenCalledTimes(2);
  } finally {
    source.onended?.();
    gameSounds.set("true");
    vi.unstubAllGlobals();
  }
});
