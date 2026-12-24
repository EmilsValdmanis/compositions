import { createContext } from "react";
import type { createGameConnection } from "#/lib/game-connection";

// Keep context identity independent of component code and generated translations.
// A development reload can update consumers before their provider rerenders.
export const GameWebSocketContext = createContext<ReturnType<typeof createGameConnection> | null>(
  null,
);
export const GameOnboardingContext = createContext<{ startTutorial: () => void } | null>(null);
