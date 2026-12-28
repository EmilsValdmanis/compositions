import { createColorScheme, createLocalStorage, createPreference } from "@ui-sdk/core";

export const boardTheme = createPreference({
  values: ["tide", "regatta", "solstice", "coral", "ghostlight"],
  defaultValue: "tide",
  attribute: "data-board-theme",
  global: true,
  storage: createLocalStorage("compositions.board-theme"),
});

export const colorScheme = createColorScheme({
  global: true,
  storage: createLocalStorage("theme"),
});

export const reducedMotion = createPreference({
  values: ["true", "false"],
  defaultValue: "false",
  attribute: "data-reduce-motion",
  global: true,
  storage: createLocalStorage("compositions.reduce-motion-enabled"),
});

export const gameSounds = createPreference({
  values: ["true", "false"],
  defaultValue: "true",
  attribute: "data-game-sounds",
  storage: createLocalStorage("compositions.game-sounds-enabled"),
});

export const gameHaptics = createPreference({
  values: ["true", "false"],
  defaultValue: "true",
  attribute: "data-game-haptics",
  storage: createLocalStorage("compositions.game-haptics-enabled"),
});
