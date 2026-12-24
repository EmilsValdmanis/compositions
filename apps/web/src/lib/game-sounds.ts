import { vibrate } from "./haptics";
import { gameSounds } from "#/lib/preferences";

export type GameSound =
  | "card-pickup"
  | "card-place"
  | "card-draw"
  | "card-discard"
  | "composition-create"
  | "joker-reclaim"
  | "turn-start"
  | "invalid-action"
  | "player-joined"
  | "player-left"
  | "round-win"
  | "game-win";

// One short mono recording, decoded once. In seconds, with a silent gap
// between cuts so resampling never clips the attack of the next effect.
const cuts = {
  flick: [0, 0.14],
  tap: [0.18, 0.1],
  slide: [0.32, 0.34],
  knock: [0.7, 0.23],
  bubble: [0.97, 0.12],
  glass: [1.13, 0.52],
  splash: [1.69, 0.67],
  fizz: [2.4, 1.19],
} as const;

type Cue = readonly [cut: keyof typeof cuts, speed: number, level: number];

const sounds: Record<GameSound, Cue> = {
  "card-pickup": ["tap", 1.14, 0.42],
  "card-place": ["flick", 1.04, 0.36],
  "card-draw": ["slide", 1.38, 0.22],
  "card-discard": ["flick", 0.8, 0.47],
  "composition-create": ["glass", 1.17, 0.29],
  "joker-reclaim": ["splash", 1.4, 0.42],
  "turn-start": ["bubble", 1, 0.53],
  "invalid-action": ["knock", 0.72, 0.52],
  "player-joined": ["bubble", 1.3, 0.46],
  "player-left": ["bubble", 0.72, 0.42],
  "round-win": ["splash", 1, 0.54],
  "game-win": ["fizz", 1, 0.65],
};

let context: AudioContext | undefined;
let recording: Promise<AudioBuffer> | undefined;

async function getRecording() {
  const audio = (context ??= new AudioContext({ latencyHint: "interactive" }));
  if (audio.state !== "running") await audio.resume();
  recording ??= fetch("/tide/effects.wav")
    .then(async (response) => {
      if (!response.ok) throw new Error("Audio unavailable");
      return audio.decodeAudioData(await response.arrayBuffer());
    })
    .catch((error: unknown) => {
      recording = undefined;
      throw error;
    });
  return { audio, buffer: await recording };
}

// Unlock Web Audio inside a user gesture, including on iOS. Mounting the
// application or receiving an unsolicited socket event must not start audio.
export function listenForAudioGesture() {
  if (typeof AudioContext === "undefined") return;
  const controller = new AbortController();
  const activate = () => {
    if (gameSounds.get().value !== "true") return;
    void getRecording().then(
      () => controller.abort(),
      () => {},
    );
  };
  for (const event of ["pointerdown", "keydown", "touchend"]) {
    document.addEventListener(event, activate, { passive: true, signal: controller.signal });
  }
  return () => controller.abort();
}

async function play([name, speed, level]: Cue, feedback = false) {
  if (
    typeof AudioContext === "undefined" ||
    (!context && navigator.userActivation?.hasBeenActive === false)
  )
    return;
  const requested = performance.now();
  try {
    const { audio, buffer } = await getRecording();
    if ((!feedback && gameSounds.get().value !== "true") || performance.now() - requested > 350)
      return;
    const source = audio.createBufferSource();
    const volume = audio.createGain();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    volume.gain.value = level;
    source.connect(volume).connect(audio.destination);
    const [offset, length] = cuts[name];
    source.start(0, offset, length);
  } catch {
    // A blocked audio device or failed fetch must never interrupt a turn.
  }
}

export function playGameSound(sound: GameSound, origin: "local" | "room" = "local") {
  if (sound === "invalid-action") vibrate("error");
  else if (sound === "turn-start") vibrate("turn");
  else if (origin === "local" && sound === "card-pickup") vibrate("pick");
  else if (origin === "local" && sound === "card-place") vibrate("place");
  if (gameSounds.get().value === "true") void play(sounds[sound]);
}

export function setGameSoundsEnabled(enabled: boolean) {
  if (gameSounds.set(enabled ? "true" : "false"))
    void play(enabled ? sounds["player-joined"] : sounds["player-left"], true);
}
