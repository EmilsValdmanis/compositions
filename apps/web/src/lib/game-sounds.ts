import { tiks } from "@rexa-developer/tiks";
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

tiks.init({
  theme: "soft",
  volume: 0.14,
});

const soundPlayers: Record<GameSound, () => void> = {
  "card-pickup": () => tiks.click(),
  "card-place": () => tiks.pop(),
  "card-draw": () => tiks.swoosh(),
  "card-discard": () => tiks.toggle(false),
  "composition-create": () => tiks.success(),
  "joker-reclaim": () => tiks.toggle(true),
  "turn-start": () => tiks.notify(),
  "invalid-action": () => tiks.error(),
  "player-joined": () => tiks.pop(),
  "player-left": () => tiks.toggle(false),
  "round-win": () => tiks.success(),
  "game-win": () => tiks.notify(),
};

export function playGameSound(sound: GameSound) {
  if (gameSounds.get().value === "true") soundPlayers[sound]();
}

export function setGameSoundsEnabled(enabled: boolean) {
  if (gameSounds.set(enabled ? "true" : "false")) tiks.toggle(enabled);
}
