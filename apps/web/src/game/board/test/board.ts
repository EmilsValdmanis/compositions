import "#/test/popovers";
import type { GameSnapshot, PlayerSnapshot } from "@compositions/protocol";
import type { ComponentProps } from "react";
import type { GameBoardView } from "../board-view";

const { act, cleanup } = await import("@testing-library/react");
const { afterEach, vi } = await import("bun:test");

if (!("elementsFromPoint" in document)) Object.assign(document, { elementsFromPoint: () => [] });

export const toastInfoMock = vi.fn();
await vi.doMock("#/components/ui/toast", () => ({
  toast: {
    error: vi.fn(),
    info: toastInfoMock,
    success: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  toastInfoMock.mockClear();
});

export function makeGame(
  hand: GameSnapshot["hand"],
  overrides: Partial<GameSnapshot> = {},
): GameSnapshot {
  return {
    phase: 1,
    round: 1,
    dealerIndex: 0,
    roundWinnerIndex: -1,
    turn: {
      number: 1,
      playerIndex: 0,
      playerId: "player-1",
      hasDrawn: true,
      mustUseDiscardDraw: false,
    },
    players: [
      {
        playerId: "player-1",
        handCount: hand.length,
        totalPoints: 0,
        pointsGained: 0,
        hasOpened: true,
      },
    ],
    hand,
    drawPileCount: 20,
    discardPile: [{ rank: 2, suit: 0 }],
    activeCompositions: [],
    ...overrides,
  };
}

export const players: PlayerSnapshot[] = [
  {
    playerId: "player-1",
    name: "Avery",
    imageUrl: "https://cdn.example.com/avery.png",
    connected: true,
    seat: 0,
    isHost: true,
    canReconnect: false,
  },
];

// Hand order persists by room and player across unmounts.
export function boardDefaults() {
  return {
    roomCode: crypto.randomUUID(),
    playerId: "player-1",
    players,
    turnState: { isMyTurn: true, canDiscard: true, canDrawDeck: false, canDrawDiscard: false },
    onDrawFromDeck: vi.fn(),
    onDrawFromDiscard: vi.fn(),
    onPlayTableAndDiscard: vi.fn(),
    onDiscardCard: vi.fn(),
    onSendEmote: vi.fn(),
  };
}

export function makeBoardProps(game: GameSnapshot) {
  return { ...boardDefaults(), game, onUpdateTurnDrafts: vi.fn() } satisfies ComponentProps<
    typeof GameBoardView
  >;
}

// Keep animation frames live for pointer moves while controlling the hold and draft timeouts.
export function mockBoardTimers() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

export const flushDraftSync = () => act(async () => vi.advanceTimersByTimeAsync(120));
