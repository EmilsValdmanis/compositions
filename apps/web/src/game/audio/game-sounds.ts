import { vibrate } from "#/lib/haptics";
import { gameSounds } from "#/lib/preferences";

export type GameSound =
  | "card-pickup"
  | "card-place"
  | "card-draw"
  | "card-discard"
  | "deck-recycle"
  | "composition-sweep"
  | "deal-choice"
  | "vote"
  | "last-card"
  | "composition-create"
  | "joker-reclaim"
  | "turn-start"
  | "invalid-action"
  | "player-joined"
  | "player-left";

export const WIN_CELEBRATION_MS = 3_200;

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
  victory: [2.4, WIN_CELEBRATION_MS / 1_000],
} as const;

type Cue = readonly [cut: keyof typeof cuts, speed: number, level: number];

const sounds: Record<GameSound, Cue> = {
  "card-pickup": ["tap", 1.14, 0.42],
  "card-place": ["flick", 1.04, 0.36],
  "card-draw": ["slide", 1.38, 0.22],
  "last-card": ["glass", 1.52, 0.32],
  "card-discard": ["flick", 0.8, 0.47],
  "deck-recycle": ["slide", 0.82, 0.33],
  "composition-sweep": ["splash", 1.78, 0.32],
  "deal-choice": ["glass", 1.32, 0.36],
  vote: ["bubble", 1.08, 0.3],
  "composition-create": ["glass", 1.17, 0.29],
  "joker-reclaim": ["splash", 1.4, 0.42],
  "turn-start": ["bubble", 1, 0.53],
  "invalid-action": ["knock", 0.72, 0.52],
  "player-joined": ["bubble", 1.3, 0.46],
  "player-left": ["bubble", 0.72, 0.42],
};

let context: AudioContext | undefined;
let recording: Promise<AudioBuffer> | undefined;

async function getRecording() {
  if (!context || context.state === "closed") {
    context = new AudioContext({ latencyHint: "interactive" });
  }
  const audio = context;
  if (audio.state !== "running") await audio.resume();
  recording ??= fetch("/tide/effects.wav?v=2")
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

// Mobile browsers can interrupt Web Audio each time the app goes into the
// background. Keep gestures available in case automatic resume is blocked.
export function listenForAudioGesture() {
  if (typeof AudioContext === "undefined") return;
  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  const activate = () => {
    if (context?.state === "running" && recording) return;
    if (gameSounds.get().value !== "true") return;
    void getRecording().catch(() => {});
  };
  let clockCheck: ReturnType<typeof setTimeout> | undefined;
  const restore = () => {
    clearTimeout(clockCheck);
    if (!context || document.hidden || gameSounds.get().value !== "true") return;
    activate();

    // A restored context can report "running" with a frozen audio clock.
    // Check once after returning, leaving healthy audio uninterrupted.
    const audio = context;
    const time = audio.currentTime;
    clockCheck = setTimeout(() => {
      if (audio !== context || audio.state !== "running" || audio.currentTime !== time) return;
      if (document.hidden || gameSounds.get().value !== "true") return;
      void audio.close().catch(() => {});
      context = undefined;
      activate();
    }, 350);
  };
  for (const event of ["pointerdown", "keydown", "touchend"]) {
    document.addEventListener(event, activate, options);
  }
  document.addEventListener("visibilitychange", restore, options);
  window.addEventListener("pageshow", restore, options);
  window.addEventListener("focus", restore, options);
  return () => {
    clearTimeout(clockCheck);
    controller.abort();
  };
}

function canPlay() {
  return (
    typeof AudioContext !== "undefined" &&
    (context !== undefined || navigator.userActivation?.hasBeenActive !== false)
  );
}

type Recording = Awaited<ReturnType<typeof getRecording>>;

function start({ audio, buffer }: Recording, [name, speed, level]: Cue, signal?: AbortSignal) {
  const source = audio.createBufferSource();
  const volume = audio.createGain();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  volume.gain.value = level;
  source.connect(volume).connect(audio.destination);
  const [offset, length] = cuts[name];
  source.start(0, offset, length);
  if (signal) {
    const stop = () => {
      volume.gain.setTargetAtTime(0, audio.currentTime, 0.008);
      source.stop(audio.currentTime + 0.04);
    };
    signal.addEventListener("abort", stop, { once: true });
    const unsubscribe = gameSounds.subscribe(() => {
      if (gameSounds.get().value !== "true") stop();
    });
    source.onended = () => {
      signal.removeEventListener("abort", stop);
      unsubscribe();
    };
  }
}

// Warm up during the reveal delay. A slow or blocked audio device must
// neither hold up the first burst nor play the chime after it has passed.
export function prepareWinSound(gameOver: boolean, signal: AbortSignal) {
  if (!canPlay() || gameSounds.get().value !== "true") return;
  let ready: Recording | undefined;
  void getRecording()
    .then((result) => {
      ready = result;
    })
    .catch(() => {});
  return () => {
    if (signal.aborted || ready?.audio.state !== "running" || gameSounds.get().value !== "true")
      return;
    try {
      start(ready, ["victory", 1, gameOver ? 0.2 : 0.16], signal);
    } catch {
      // The confetti can still play if the audio device disconnects.
    }
  };
}

async function play(cue: Cue, feedback = false) {
  if (!canPlay()) return;
  const requested = performance.now();
  try {
    const record = await getRecording();
    if ((!feedback && gameSounds.get().value !== "true") || performance.now() - requested > 350)
      return;
    start(record, cue);
  } catch {
    // A blocked audio device or failed fetch must never interrupt a turn.
  }
}

export function playGameSound(sound: GameSound, origin: "local" | "room" = "local") {
  if (sound === "invalid-action") vibrate("error");
  else if (sound === "turn-start" || sound === "deal-choice") vibrate("turn");
  else if (origin === "local" && sound === "card-pickup") vibrate("pick");
  else if (origin === "local" && sound === "card-place") vibrate("place");
  if (gameSounds.get().value !== "true") return;
  const [cut, speed, level] = sounds[sound];
  const pitch = sound.startsWith("card-") ? 1 + (Math.random() - 0.5) * 0.07 : 1;
  void play([cut, speed * pitch, level]);
}

export function setGameSoundsEnabled(enabled: boolean) {
  if (gameSounds.set(enabled ? "true" : "false"))
    void play(enabled ? sounds["player-joined"] : sounds["player-left"], true);
}
