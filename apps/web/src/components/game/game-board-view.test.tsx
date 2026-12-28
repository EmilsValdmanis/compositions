// @vitest-environment jsdom
import "#/test/popovers";
import { createStore } from "@tanstack/store";
import { GameWebSocketContext } from "#/components/game-contexts";
import { initialLobbyState, type LobbyState } from "#/lib/game-lobby-state";
import { type ComponentProps } from "react";
import {
  type ActionResult,
  type CardSnapshot,
  type GameSnapshot,
  type PlayerSnapshot,
  type TablePlayRequest,
} from "@compositions/protocol";

const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { afterEach, beforeEach, describe, expect, it, vi } = await import("bun:test");

if (!("elementsFromPoint" in document)) Object.assign(document, { elementsFromPoint: () => [] });

const toastInfoMock = vi.fn();
await vi.doMock("#/components/ui/toast", () => ({
  toast: {
    error: vi.fn(),
    info: toastInfoMock,
    success: vi.fn(),
  },
}));

const gameCardModule = await import("#/components/game/game-card");
const { GameBoardView } = await import("#/components/game/game-board-view");

beforeEach(() => {
  cleanup();

  toastInfoMock.mockClear();
});

afterEach(() => {
  cleanup();
});

function makeGame(
  hand: GameSnapshot["hand"],
  overrides: Partial<GameSnapshot> & {
    players?: GameSnapshot["players"];
    activeCompositions?: GameSnapshot["activeCompositions"];
  } = {},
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

const players: PlayerSnapshot[] = [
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

describe("GameBoardView drag sensors", () => {
  it("draws once when a touch hold releases in place before the server replies", async () => {
    vi.useFakeTimers();
    try {
      const onDrawFromDeck = vi.fn();
      const initial = makeGame([{ rank: 9, suit: 0 }]);
      initial.turn.hasDrawn = false;
      const view = render(
        <GameBoardView
          game={initial}
          roomCode="ABCDEF"
          playerId="player-1"
          players={players}
          turnState={{
            isMyTurn: true,
            canDrawDeck: true,
            canDrawDiscard: false,
            canDiscard: false,
          }}
          onDrawFromDeck={onDrawFromDeck}
          onDrawFromDiscard={vi.fn()}
          onDiscardCard={vi.fn()}
          onPlayTableAndDiscard={vi.fn()}
          onSendEmote={vi.fn()}
        />,
      );
      const pile = view.container.querySelector<HTMLButtonElement>('[data-draw-source="deck"]')!;
      const held = { ...pointer, pointerType: "touch" };
      fireEvent.pointerDown(pile, held);
      await act(async () => vi.advanceTimersByTime(185));
      expect(onDrawFromDeck).toHaveBeenCalledOnce();
      fireEvent.pointerUp(pile, held);
      fireEvent.click(pile, { detail: 1, pointerId: held.pointerId, pointerType: "touch" });
      expect(onDrawFromDeck).toHaveBeenCalledOnce();
      expect(view.container.querySelector(".card-in-flight")).toBeNull();
      // A new intentional tap still works, even if the earlier move was rejected.
      fireEvent.pointerDown(pile, held);
      fireEvent.pointerUp(pile, held);
      fireEvent.click(pile, { detail: 1 });
      expect(onDrawFromDeck).toHaveBeenCalledTimes(2);
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  it("restricts drag scrolling to the hand and table and requires a deliberate hold on touch", () => {
    const view = render(
      <GameBoardView
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
        ])}
        roomCode="ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );

    const scrollers = view.container.querySelectorAll("[data-board-scroll]");
    expect(scrollers).toHaveLength(2);
    const card = view.container.querySelector<HTMLButtonElement>("[data-hand-key] button")!;
    expect(card.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.pointerDown(card, { ...pointer, pointerType: "touch" });
    fireEvent.pointerMove(document, { ...pointer, pointerType: "touch", clientX: 12 });
    fireEvent.pointerUp(document, { ...pointer, pointerType: "touch", clientX: 12 });
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    fireEvent.pointerDown(card, pointer);
    fireEvent.pointerMove(document, { ...pointer, clientX: 2 });
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    fireEvent.pointerMove(document, { ...pointer, clientX: 8 });
    expect(view.container.querySelector(".card-in-flight")).toBeTruthy();
    expect(view.container.querySelector<HTMLDivElement>(".drag-layer")?.style.transform).toBe(
      "translate3d(8px, 8px, 0px)",
    );
    fireEvent.pointerCancel(document, pointer);
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    fireEvent.keyDown(card, { code: "Space", key: " " });
    expect(view.container.querySelector(".card-in-flight")).toBeTruthy();
    for (let steps = 0; steps < 2; steps++)
      fireEvent.keyDown(document, { code: "ArrowRight", key: "ArrowRight" });
    expect(handOrder()).toEqual(["2-0-1", "3-0-1", "1-0-1"]);
    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    expect(handOrder()).toEqual(["1-0-1", "2-0-1", "3-0-1"]);
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    expect(view.container.querySelector('[data-slot="turn-start-cue"]')).toBeNull();
    expect(toastInfoMock).toHaveBeenCalledWith("Your turn", {
      id: "your-turn:player-1:1:1",
      duration: 1_600,
    });
    const handCards = view.container.querySelector(".hand-fan");
    expect(handCards?.className).toContain("w-max");
    expect(handCards?.className).toContain("mx-auto");
    expect(handCards?.parentElement?.className).toContain("overflow-x-auto");
  });
});

describe("GameBoardView deck draws", () => {
  it("places the drawn card under a stationary pointer when the server responds mid-drag", async () => {
    const onDrawFromDeck = vi.fn();
    const initialGame = makeGame([{ rank: 5, suit: 3 }], {
      turn: {
        number: 1,
        playerIndex: 0,
        playerId: "player-1",
        hasDrawn: false,
        mustUseDiscardDraw: false,
      },
    });
    const boardProps: ComponentProps<typeof GameBoardView> = {
      game: initialGame,
      roomCode: "DRAW",
      playerId: "player-1",
      players,
      turnState: {
        canDrawDeck: true,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: true,
      },
      onDiscardCard: vi.fn(),
      onDrawFromDeck,
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
    };

    const view = render(<GameBoardView {...boardProps} />);

    await act(async () => {
      dragStart("draw-pile");
    });
    await act(async () => dragOver("draw-pile", "5-3-1"));

    view.rerender(
      <GameBoardView
        {...boardProps}
        game={makeGame(
          [
            { rank: 5, suit: 3 },
            { rank: 7, suit: 3 },
          ],
          { turn: { ...initialGame.turn, hasDrawn: true } },
        )}
      />,
    );

    await act(async () => {
      dragEnd("draw-pile", "5-3-1");
    });

    expect(onDrawFromDeck).toHaveBeenCalledTimes(1);
    expect(handOrder()).toEqual(["7-3-1", "5-3-1"]);
  });

  it("does not strand a committed draw when the drag is canceled", async () => {
    const initialGame = makeGame([{ rank: 5, suit: 3 }], {
      turn: {
        number: 1,
        playerIndex: 0,
        playerId: "player-1",
        hasDrawn: false,
        mustUseDiscardDraw: false,
      },
    });
    const boardProps: ComponentProps<typeof GameBoardView> = {
      game: initialGame,
      roomCode: "DRAW-CANCEL",
      playerId: "player-1",
      players,
      turnState: {
        canDrawDeck: true,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: true,
      },
      onDiscardCard: vi.fn(),
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
    };

    const view = render(<GameBoardView {...boardProps} />);
    await act(async () => {
      dragStart("draw-pile");
    });
    view.rerender(
      <GameBoardView
        {...boardProps}
        game={makeGame(
          [
            { rank: 5, suit: 3 },
            { rank: 7, suit: 3 },
          ],
          { turn: { ...initialGame.turn, hasDrawn: true } },
        )}
      />,
    );

    await act(async () => fireEvent.pointerCancel(document, pointer));

    expect(handOrder()).toEqual(["5-3-1", "7-3-1"]);
  });
});

const pointer = {
  isPrimary: true,
  pointerType: "mouse",
  pointerId: 1,
  buttons: 1,
  button: 0,
  clientX: 0,
  clientY: 0,
};
function handOrder() {
  return Array.from(
    document.querySelectorAll<HTMLElement>("[data-hand-key]"),
    (el) => el.dataset.handKey,
  );
}
// jsdom has no layout. Give the requested target and its ancestor zone
// a shared rectangle, and let the real SDK process the pointer stream.
function aimAt(overId: string) {
  const target = document.querySelector<HTMLElement>('[data-drop-id="' + overId + '"]');
  expect(target).toBeTruthy();
  for (const el of document.querySelectorAll<HTMLElement>("[data-drop-id]")) {
    el.getBoundingClientRect = () =>
      el.contains(target) ? new DOMRect(45, 45, 20, 20) : new DOMRect(240, 240, 20, 20);
  }
  return { ...pointer, clientX: 55, clientY: 55 };
}
function dragStart(handKey: string) {
  const card = document.querySelector<HTMLElement>('[data-drag-id="' + handKey + '"]')!;
  fireEvent.pointerDown(card, pointer);
  fireEvent.pointerMove(document, { ...pointer, clientX: 7 });
}
function dragEnd(_handKey: string, overId: string) {
  fireEvent.pointerUp(document, { ...aimAt(overId), buttons: 0 });
  // jsdom omits the post-drag click that the SDK consumes before the next tap.
  fireEvent.click(document.body);
}
async function dragOver(_handKey: string, overId: string) {
  fireEvent.pointerMove(document, aimAt(overId));
  await new Promise((resolve) => window.requestAnimationFrame(resolve));
}

async function chooseHandAction(view: ReturnType<typeof render>, name: string) {
  fireEvent.click(view.getByRole("button", { name: "Open Avery’s menu" }));
  const action = await view.findByRole("menuitem", { name });
  await act(async () => fireEvent.click(action));
}

describe("GameBoardView draft returns", () => {
  it("opens a sortable hand gap while returning a draft card and restores order on reset", async () => {
    const view = render(
      <GameBoardView
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
        ])}
        roomCode="RESET-ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );

    await act(async () => {
      dragStart("2-0-1");
    });
    await act(async () => {
      dragEnd("2-0-1", "new-composition-drop-zone");
    });
    await act(async () => {
      dragStart("3-0-1");
    });
    await act(async () => {
      dragEnd("3-0-1", "2-0-1");
    });

    await act(async () => {
      dragStart("2-0-1");
    });
    await act(async () => {
      await dragOver("2-0-1", "1-0-1");
    });

    expect(
      view.container.querySelector('.card-in-flight[aria-hidden="true"] [data-card-rank="2"]'),
    ).toBeTruthy();
    expect(handOrder()).toEqual(["2-0-1", "1-0-1"]);

    await act(async () => {
      dragEnd("2-0-1", "1-0-1");
    });
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    expect(handOrder()).toEqual(["2-0-1", "1-0-1"]);

    await chooseHandAction(view, "Reset");

    expect(handOrder()).toEqual(["1-0-1", "2-0-1", "3-0-1"]);
  });
});

const flushDraftSync = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 140)));

describe("GameBoardView draft synchronization", () => {
  it("debounces settled previews, skips mid-drag broadcasts, and clears drafts cleanly", async () => {
    const game = makeGame([
      { rank: 5, suit: 1 },
      { rank: 6, suit: 1 },
      { rank: 7, suit: 1 },
    ]);
    const beforeDraw = { ...game, turn: { ...game.turn, hasDrawn: false } };
    const onUpdateTurnDrafts = vi.fn();
    const props = {
      roomCode: "SYNC",
      onSetHandOrder: vi.fn(),
      playerId: "player-1",
      players,
      turnState: { canDrawDeck: false, canDrawDiscard: false, canDiscard: true, isMyTurn: true },
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
      onDiscardCard: vi.fn(),
      onUpdateTurnDrafts,
    };
    // Fresh turn observed before drawing sends no redundant empty draft update.
    const view = render(
      <GameBoardView
        {...props}
        game={beforeDraw}
        turnState={{ canDrawDeck: true, canDrawDiscard: true, canDiscard: false, isMyTurn: true }}
      />,
    );
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    view.rerender(<GameBoardView {...props} game={game} />);
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    await act(async () => dragStart("5-1-1"));
    await act(async () => dragEnd("5-1-1", "new-composition-drop-zone"));
    expect(props.onSetHandOrder).toHaveBeenCalledExactlyOnceWith(1, []);
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({
      compositions: [expect.objectContaining({ cards: [game.hand[0]] })],
    });

    view.rerender(<GameBoardView {...props} game={structuredClone(game)} />);
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    // Mid-drag hover previews stay local and do not send draft updates.
    await act(async () => dragStart("6-1-1"));
    await act(async () => dragOver("6-1-1", "5-1-1"));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    await act(async () => fireEvent.pointerCancel(document, pointer));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    // Clearing a previously published draft sends an empty update once settled.
    await chooseHandAction(view, "Reset");
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(2);
    expect(onUpdateTurnDrafts).toHaveBeenLastCalledWith({ compositions: [] });

    view.rerender(
      <GameBoardView
        {...props}
        game={game}
        turnState={{ ...props.turnState, isMyTurn: false, canDiscard: false }}
      />,
    );
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(2);

    view.rerender(
      <GameBoardView
        {...props}
        game={{ ...game, turn: { ...game.turn, number: 3, hasDrawn: false } }}
        turnState={{ canDrawDeck: true, canDrawDiscard: true, canDiscard: false, isMyTurn: true }}
      />,
    );
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(2);
    fireEvent.click(view.getByRole("button", { name: "Open Avery’s menu" }));
    expect(await view.findByRole("menuitem", { name: "Sort by rank" })).toBeTruthy();
    expect(view.queryByRole("menuitem", { name: "Reset" })).toBeNull();
  });

  it("clears any stale server draft when remounting mid-turn after drawing", async () => {
    const onUpdateTurnDrafts = vi.fn();
    render(
      <GameBoardView
        roomCode="REMOUNT"
        playerId="player-1"
        players={players}
        game={makeGame([
          { rank: 5, suit: 1 },
          { rank: 6, suit: 1 },
        ])}
        turnState={{ canDrawDeck: false, canDrawDiscard: false, canDiscard: true, isMyTurn: true }}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
        onDiscardCard={vi.fn()}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({ compositions: [] });
  });

  it("cancels a pending draft update on immediate submit and resumes syncing if rejected", async () => {
    const run = [
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
      { rank: 7, suit: 3 },
    ];
    const extra = { rank: 9, suit: 1 };
    const queen = { rank: 12, suit: 0 };
    const onUpdateTurnDrafts = vi.fn();
    let rejectSubmit!: (error: Error) => void;
    const onPlayTableAndDiscard = vi.fn(
      () =>
        new Promise<ActionResult>((_, reject) => {
          rejectSubmit = reject;
        }),
    );
    const view = render(
      <GameBoardView
        roomCode="CANCEL"
        playerId="player-1"
        players={players}
        game={makeGame([...run, extra, queen])}
        turnState={{ canDrawDeck: false, canDrawDiscard: false, canDiscard: true, isMyTurn: true }}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onSendEmote={vi.fn()}
        onDiscardCard={vi.fn()}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );
    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    // Discard before the 120ms debounce window elapses.
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Discard Q of Hearts" }));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    expect(onPlayTableAndDiscard).toHaveBeenCalledOnce();

    // After the server rejects the submission, pending draft sync resumes automatically.
    await act(async () => {
      rejectSubmit(new Error("initial_points"));
      await Promise.resolve();
    });
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenLastCalledWith({
      compositions: [expect.objectContaining({ cards: run })],
    });
  });

  it("does not re-render hand or pile cards when hovering across table and discard drop targets", async () => {
    const game = makeGame(
      [
        { rank: 1, suit: 0 },
        { rank: 2, suit: 0 },
        { rank: 3, suit: 0 },
      ],
      {
        activeCompositions: [
          {
            type: "set",
            cards: [
              { rank: 9, suit: 0 },
              { rank: 9, suit: 1 },
              { rank: 9, suit: 2 },
            ],
            points: 27,
            complete: false,
          },
          {
            type: "run",
            cards: [
              { rank: 5, suit: 3 },
              { rank: 6, suit: 3 },
              { rank: 7, suit: 3 },
            ],
            points: 18,
            complete: false,
          },
        ],
      },
    );
    render(
      <GameBoardView
        roomCode="HOVER"
        playerId="player-1"
        players={players}
        game={game}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
        onDiscardCard={vi.fn()}
        onUpdateTurnDrafts={vi.fn()}
      />,
    );
    await act(async () => dragStart("1-0-1"));
    using cardRenderSpy = vi.spyOn(gameCardModule, "gameCardProps");
    for (const target of [
      "table-composition-0",
      "table-composition-edge-0-end",
      "table-composition-1",
      "table-composition-edge-1-start",
      "new-composition-drop-zone",
      "discard-pile",
    ]) {
      await act(async () => dragOver("1-0-1", target));
    }
    const renderedSizes = cardRenderSpy.mock.calls.map(([props]) => props.size);
    expect(renderedSizes).not.toContain("hand");
    expect(renderedSizes).not.toContain("pile");

    await act(async () => dragOver("1-0-1", "table-composition-edge-0-end"));
    expect(document.querySelector(".drag-layer")?.getAttribute("data-edge-active")).toBe("true");
    await act(async () => fireEvent.pointerCancel(document, pointer));
    expect(document.querySelector(".drag-layer")?.getAttribute("data-edge-active")).toBeNull();
  });

  it("resynchronizes staged drafts and empty clears after a WebSocket reconnect", async () => {
    const store = createStore<LobbyState>({
      ...initialLobbyState(),
      connectionStatus: "connected",
      sessionId: "sess-1",
      playerId: "player-1",
    });
    const connection = { store, commands: {} as never };
    const run = [
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
      { rank: 7, suit: 3 },
    ];
    const game = makeGame([...run, { rank: 12, suit: 0 }]);
    const beforeDraw = { ...game, turn: { ...game.turn, hasDrawn: false } };
    const onUpdateTurnDrafts = vi.fn(() =>
      store.get().connectionStatus === "connected" ? undefined : "connection_unavailable",
    );
    const props = {
      roomCode: "RECON",
      onSetHandOrder: vi.fn(),
      playerId: "player-1",
      players,
      turnState: { canDrawDeck: false, canDrawDiscard: false, canDiscard: true, isMyTurn: true },
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
      onDiscardCard: vi.fn(),
      onUpdateTurnDrafts,
    };
    const view = render(
      <GameWebSocketContext value={connection}>
        <GameBoardView
          {...props}
          game={beforeDraw}
          turnState={{ canDrawDeck: true, canDrawDiscard: true, canDiscard: false, isMyTurn: true }}
        />
      </GameWebSocketContext>,
    );
    view.rerender(
      <GameWebSocketContext value={connection}>
        <GameBoardView {...props} game={game} />
      </GameWebSocketContext>,
    );

    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));

    // Disconnect before the 120ms debounce fires.
    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "disconnected" }));
    });
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    // Reconnecting resynchronizes the pending staged draft.
    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "connected" }));
    });
    await flushDraftSync();
    expect(props.onSetHandOrder).toHaveBeenCalledTimes(2);
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({
      compositions: [expect.objectContaining({ cards: run })],
    });

    // Clearing a draft while disconnected resynchronizes an empty clear after reconnect.
    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "disconnected" }));
    });
    await chooseHandAction(view, "Reset");
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "connected" }));
    });
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(2);
    expect(onUpdateTurnDrafts).toHaveBeenLastCalledWith({ compositions: [] });
  });
});

describe("GameBoardView hand ordering", () => {
  it("restores hand order when a reordered card is dropped outside the board", async () => {
    const onDiscardCard = vi.fn();
    const onPlayTableAndDiscard = vi.fn();
    render(
      <GameBoardView
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
        ])}
        roomCode="OUTSIDE-ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={onDiscardCard}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onSendEmote={vi.fn()}
      />,
    );
    await act(async () => {
      dragStart("2-0-1");
    });
    await act(async () => {
      await dragOver("2-0-1", "1-0-1");
    });
    expect(handOrder()).toEqual(["2-0-1", "1-0-1", "3-0-1"]);
    await act(async () => {
      fireEvent.pointerUp(document, { ...pointer, clientX: -24, clientY: -24, buttons: 0 });
    });
    expect(handOrder()).toEqual(["1-0-1", "2-0-1", "3-0-1"]);
    expect(onDiscardCard).not.toHaveBeenCalled();
    expect(onPlayTableAndDiscard).not.toHaveBeenCalled();
  });

  it("keeps all 13 cards in one fan while dragging a joker across the hand", async () => {
    const cards = Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, suit: 0 }));
    const view = render(
      <GameBoardView
        game={makeGame([{ isJoker: true }, ...cards])}
        roomCode="JOKER-ORDER"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );

    await act(async () => dragStart("joker-1"));
    await act(async () => dragOver("joker-1", "12-0-1"));
    await act(async () => dragOver("joker-1", "12-0-1"));

    const fan = view.container.querySelector<HTMLElement>(".hand-fan")!;
    expect(fan.style.getPropertyValue("--columns")).toBe("13");
    expect(handOrder()).toEqual([...cards.map(({ rank }) => `${rank}-0-1`), "joker-1"]);
    await act(async () => dragEnd("joker-1", "12-0-1"));
    expect(handOrder().at(-1)).toBe("joker-1");
  });

  it("opens a sortable composition gap as a hand card first enters it", async () => {
    const onUpdateTurnDrafts = vi.fn();

    render(
      <GameBoardView
        game={makeGame([
          { rank: 5, suit: 3 },
          { rank: 6, suit: 3 },
          { rank: 7, suit: 3 },
        ])}
        roomCode="DRAFT-ENTRY-PREVIEW"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );

    await act(async () => dragStart("5-3-1"));
    await act(async () => dragEnd("5-3-1", "new-composition-drop-zone"));
    await act(async () => dragStart("6-3-1"));
    await act(async () => dragEnd("6-3-1", "5-3-1"));
    await flushDraftSync();

    onUpdateTurnDrafts.mockClear();

    await act(async () => dragStart("7-3-1"));
    await act(async () => dragOver("7-3-1", "5-3-1"));

    // Mid-drag hover opens the local DOM gap without sending a draft update.
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    const draft = document.querySelector('[data-drop-id^="draft-composition-"]');
    expect(
      Array.from(
        draft!.querySelectorAll<HTMLElement>("[data-drag-id]"),
        (el) => el.dataset.dragId!,
      ).sort((a, b) => a.localeCompare(b)),
    ).toEqual(["5-3-1", "6-3-1", "7-3-1"]);

    await act(async () => dragOver("7-3-1", "6-3-1"));
    await act(async () => dragOver("7-3-1", "5-3-1"));
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    await act(async () => dragEnd("7-3-1", "5-3-1"));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);
  });

  it("defers composition reordering until drop so alternating collisions cannot update-loop", async () => {
    const onUpdateTurnDrafts = vi.fn();

    render(
      <GameBoardView
        game={makeGame([
          { rank: 5, suit: 3 },
          { rank: 6, suit: 3 },
          { rank: 7, suit: 3 },
        ])}
        roomCode="STABLE-DRAFT-ORDER"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );

    await act(async () => dragStart("5-3-1"));
    await act(async () => dragEnd("5-3-1", "new-composition-drop-zone"));
    await act(async () => dragStart("6-3-1"));
    await act(async () => dragEnd("6-3-1", "5-3-1"));
    await act(async () => dragStart("7-3-1"));
    await act(async () => dragEnd("7-3-1", "6-3-1"));
    await flushDraftSync();

    onUpdateTurnDrafts.mockClear();
    await act(async () => dragStart("5-3-1"));
    await act(async () => dragOver("5-3-1", "7-3-1"));
    await act(async () => dragOver("5-3-1", "6-3-1"));
    await act(async () => dragOver("5-3-1", "7-3-1"));

    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    await act(async () => dragEnd("5-3-1", "7-3-1"));
    await flushDraftSync();

    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);
    expect(onUpdateTurnDrafts.mock.calls[0]?.[0].compositions[0]?.cards).toEqual([
      { rank: 5, suit: 3 },
      { rank: 7, suit: 3 },
      { rank: 6, suit: 3 },
    ]);
  });
});

describe("GameBoardView discard drops", () => {
  it("shows the turn-start toast only for the active player", () => {
    const sharedProps = {
      game: makeGame([]),
      roomCode: "ROOM",
      playerId: "player-1",
      players,
      onDiscardCard: vi.fn(),
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
    } satisfies Omit<ComponentProps<typeof GameBoardView>, "turnState">;
    const view = render(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: false,
        }}
      />,
    );

    expect(toastInfoMock).not.toHaveBeenCalled();

    view.rerender(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
      />,
    );

    expect(toastInfoMock).toHaveBeenCalledTimes(1);
    expect(toastInfoMock).toHaveBeenCalledWith("Your turn", {
      id: "your-turn:player-1:1:1",
      duration: 1_600,
    });
    expect(view.container.querySelector('[data-slot="turn-start-cue"]')).toBeNull();

    view.rerender(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
      />,
    );

    expect(toastInfoMock).toHaveBeenCalledTimes(1);
  });

  it("commits a staged table play and discard as one action", async () => {
    const onDiscardCard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "discard_card",
      playerId: "player-1",
      ok: true,
    });
    const onPlayTableAndDiscard = vi
      .fn<
        (play: TablePlayRequest, cardIndex: number, card: CardSnapshot) => Promise<ActionResult>
      >()
      .mockResolvedValue({
        action: "play_and_discard",
        playerId: "player-1",
        ok: true,
      });

    const view = render(
      <GameBoardView
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 13, suit: 3 },
          { rank: 12, suit: 2 },
          { rank: 11, suit: 1 },
        ])}
        roomCode="ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={onDiscardCard}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onSendEmote={vi.fn()}
      />,
    );

    expect(view.getByLabelText("Avery’s turn")).toBeTruthy();

    await act(async () => {
      dragStart("1-0-1");
    });
    await act(async () => {
      dragEnd("1-0-1", "new-composition-drop-zone");
    });
    await act(async () => {
      dragStart("12-2-1");
    });
    await act(async () => {
      dragEnd("12-2-1", "discard-pile");
    });

    await waitFor(() => expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1));
    expect(onPlayTableAndDiscard.mock.calls[0]?.[1]).toBe(1);
    expect(onPlayTableAndDiscard.mock.calls[0]?.[2]).toEqual({ rank: 12, suit: 2 });
    expect(onDiscardCard).not.toHaveBeenCalled();
  });

  it("marks an invalid composition after the combined discard is rejected", async () => {
    const onPlayTableAndDiscard = vi
      .fn<
        (play: TablePlayRequest, cardIndex: number, card: CardSnapshot) => Promise<ActionResult>
      >()
      .mockRejectedValue(new Error("not a valid composition"));
    const view = render(
      <GameBoardView
        game={makeGame([
          { rank: 5, suit: 0 },
          { rank: 7, suit: 0 },
          { rank: 8, suit: 0 },
          { rank: 2, suit: 1 },
        ])}
        roomCode="ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onSendEmote={vi.fn()}
      />,
    );

    for (const [handKey, target] of [
      ["5-0-1", "new-composition-drop-zone"],
      ["7-0-1", "5-0-1"],
      ["8-0-1", "5-0-1"],
    ] as const) {
      await act(async () => dragStart(handKey));
      await act(async () => dragEnd(handKey, target));
    }

    await act(async () => dragStart("2-1-1"));
    await act(async () => dragOver("2-1-1", "7-0-1"));
    await act(async () => dragEnd("2-1-1", "discard-pile"));

    await waitFor(() => expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1));
    expect(handOrder()).toEqual(["2-1-1"]);
    await waitFor(() =>
      expect(view.container.querySelector('[aria-invalid="true"]')).not.toBeNull(),
    );
  });

  it("keeps an unopened player’s discard staged when the server rejects a reclaim-only play", async () => {
    const onDiscardCard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "discard_card",
      playerId: "player-1",
      ok: true,
    });
    const onPlayTableAndDiscard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "play_and_discard",
      playerId: "player-1",
      ok: false,
    });

    render(
      <GameBoardView
        game={makeGame(
          [
            { rank: 6, suit: 0 },
            { rank: 2, suit: 3 },
          ],
          {
            players: [
              {
                playerId: "player-1",
                handCount: 2,
                totalPoints: 0,
                pointsGained: 0,
                hasOpened: false,
              },
            ],
            activeCompositions: [
              {
                type: "run",
                cards: [{ rank: 5, suit: 0 }, { isJoker: true }, { rank: 7, suit: 0 }],
                jokerRepresentations: {
                  1: [{ rank: 6, suit: 0 }],
                },
                points: 18,
                complete: false,
              },
            ],
          },
        )}
        roomCode="ROOM"
        playerId="player-1"
        players={players}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
        onDiscardCard={onDiscardCard}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onSendEmote={vi.fn()}
      />,
    );

    await act(async () => {
      dragStart("6-0-1");
    });
    await act(async () => {
      dragEnd("6-0-1", "table-composition-joker-0-1");
    });
    await act(async () => {
      dragStart("2-3-1");
    });
    await act(async () => {
      dragEnd("2-3-1", "discard-pile");
    });

    expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1);
    expect(onDiscardCard).not.toHaveBeenCalled();
  });
});

describe("GameBoardView spectator turn drafts", () => {
  it("updates only the active player's count and stops subtracting after submission", () => {
    const run = [5, 6, 7].map((rank) => ({ rank, suit: 0 }));
    const game = makeGame([], {
      activeCompositions: [{ type: "run", cards: run, points: 18, complete: false }],
      turnActivity: {
        playerId: "player-1",
        round: 1,
        turnNumber: 1,
        draftCompositions: [
          { id: "new", cards: [0, 1, 2].map((suit) => ({ rank: 9, suit })) },
          { id: "add", tableIndex: 0, cards: [{ rank: 8, suit: 0 }] },
        ],
      },
    });
    const active = { ...game.players[0]!, handCount: 9 };
    const other = { ...active, playerId: "player-2", handCount: 7 };
    game.players = [active, other];
    const props = {
      roomCode: "ROOM",
      viewerMode: "spectator",
      playerId: "",
      players: [
        ...players,
        { ...players[0]!, playerId: other.playerId, name: "Blair", seat: 1, isHost: false },
      ],
      turnState: { isMyTurn: false, canDrawDeck: false, canDrawDiscard: false, canDiscard: false },
      onDiscardCard: vi.fn(),
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
    } satisfies Omit<ComponentProps<typeof GameBoardView>, "game">;
    const view = render(<GameBoardView {...props} game={game} />);
    expect(view.getByLabelText("5 cards").getAttribute("data-card-motion-player")).toBe(
      active.playerId,
    );
    expect(view.getByLabelText("7 cards").getAttribute("data-card-motion-player")).toBe(
      other.playerId,
    );
    view.rerender(<GameBoardView {...props} game={{ ...game, turnActivity: undefined }} />);
    expect(view.getByLabelText("9 cards")).toBeTruthy();
    view.rerender(
      <GameBoardView
        {...props}
        game={{
          ...game,
          players: [{ ...active, handCount: 5 }, other],
          turnActivity: {
            ...game.turnActivity!,
            compositionActivities: [{ tableIndex: 0, kind: "addition" }],
          },
        }}
      />,
    );
    expect(view.getByLabelText("5 cards")).toBeTruthy();
  });

  it("shows a duplicate-key joker reclaim draft as reclaim instead of add", () => {
    const view = render(
      <GameBoardView
        game={{
          ...makeGame([]),
          turn: {
            number: 1,
            playerIndex: 1,
            playerId: "player-2",
            hasDrawn: true,
            mustUseDiscardDraw: false,
          },
          activeCompositions: [
            {
              type: "run",
              cards: [
                { isJoker: true },
                { rank: 4, suit: 1 },
                { rank: 5, suit: 1 },
                { rank: 6, suit: 1 },
                { rank: 7, suit: 1 },
              ],
              jokerRepresentations: {
                0: [{ rank: 3, suit: 1 }],
              },
              points: 30,
              complete: false,
            },
          ],
          turnActivity: {
            playerId: "player-2",
            round: 1,
            turnNumber: 1,
            baselineCompositions: [
              {
                type: "run",
                cards: [
                  { isJoker: true },
                  { rank: 4, suit: 1 },
                  { rank: 5, suit: 1 },
                  { rank: 6, suit: 1 },
                  { rank: 7, suit: 1 },
                ],
                jokerRepresentations: {
                  0: [{ rank: 3, suit: 1 }],
                },
                points: 30,
                complete: false,
              },
            ],
            draftCompositions: [
              {
                id: "draft-table-0",
                tableIndex: 0,
                cards: [{ rank: 3, suit: 1 }],
                cardPlacements: [{ reclaimJokerIndex: 0 }],
              },
            ],
          },
        }}
        roomCode="ROOM"
        playerId="player-1"
        players={[
          ...players,
          {
            playerId: "player-2",
            name: "Blair",
            connected: true,
            seat: 1,
            isHost: false,
            canReconnect: false,
          },
        ]}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: false,
          isMyTurn: false,
        }}
        onDiscardCard={vi.fn()}
        onDrawFromDeck={vi.fn()}
        onDrawFromDiscard={vi.fn()}
        onPlayTableAndDiscard={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );

    expect(view.getByText("Reclaim")).toBeTruthy();
    expect(view.queryByText("Add")).toBeNull();
  });
});

describe("GameBoardView collection handoff", () => {
  it("settles a collection when the board has no measurable animation anchors", () => {
    const discarded = { rank: 13, suit: 0 };
    const collected = [0, 1, 2, 3].map((suit) => ({ rank: 9, suit }));
    const playing = makeGame([discarded], {
      activeCompositions: [{ type: "set", cards: collected, points: 36, complete: true }],
    });
    const roundOver = makeGame([], {
      discardPile: [discarded, ...collected, ...playing.discardPile],
      roundWinnerIndex: 0,
    });
    const onCollectionSettled = vi.fn();
    const props: Omit<ComponentProps<typeof GameBoardView>, "game"> = {
      roomCode: "ROOM",
      playerId: "player-1",
      players,
      turnState: {
        canDrawDeck: false,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: false,
      },
      onDiscardCard: vi.fn(),
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onSendEmote: vi.fn(),
      onCollectionSettled,
    };
    const view = render(<GameBoardView game={playing} {...props} />);
    expect(onCollectionSettled).not.toHaveBeenCalled();

    view.rerender(<GameBoardView game={roundOver} {...props} />);

    expect(onCollectionSettled).toHaveBeenCalledExactlyOnceWith(roundOver);
  });
});
describe("GameBoardView tap controls", () => {
  function options(game: GameSnapshot) {
    return {
      roomCode: "TOUCH",
      playerId: "player-1",
      players,
      game,
      turnState: { isMyTurn: true, canDiscard: true, canDrawDeck: false, canDrawDiscard: false },
      onDrawFromDeck: vi.fn(),
      onDrawFromDiscard: vi.fn(),
      onPlayTableAndDiscard: vi.fn(),
      onDiscardCard: vi.fn(),
      onUpdateTurnDrafts: vi.fn(),
      onSendEmote: vi.fn(),
    } satisfies ComponentProps<typeof GameBoardView>;
  }

  it.each(["touch", "mouse"])("selects the visible overlapping card once on %s", (pointerType) => {
    const view = render(
      <GameBoardView
        {...options(
          makeGame([
            { rank: 4, suit: 1 },
            { rank: 5, suit: 1 },
            { rank: 6, suit: 1 },
          ]),
        )}
      />,
    );
    const under = view.getByLabelText("4 of Diamonds");
    const top = view.getByLabelText("5 of Diamonds");
    fireEvent.click(under);
    const tap = { ...pointer, pointerType, clientX: 55, clientY: 640 };
    // A mobile browser can target the raised neighbour even though the
    // next card is painted above it at the contact point.
    using hit = vi.spyOn(document, "elementsFromPoint").mockReturnValue([top, under]);
    fireEvent.pointerDown(under, tap);
    fireEvent.pointerUp(under, { ...tap, buttons: 0 });
    fireEvent.click(under, { ...tap, detail: 1 });
    expect(under.getAttribute("aria-pressed")).toBe("true");
    expect(top.getAttribute("aria-pressed")).toBe("true");
    expect(hit).toHaveBeenCalledWith(55, 640);
    fireEvent.click(under, { detail: 0 });
    expect(under.getAttribute("aria-pressed")).toBe("false");
  });

  it("uses the piles and table as destinations and keeps hand actions inside the player's menu", async () => {
    const props = options(
      makeGame([
        { rank: 4, suit: 1 },
        { rank: 5, suit: 1 },
        { rank: 6, suit: 1 },
      ]),
    );
    const view = render(<GameBoardView {...props} />);
    const table = () =>
      view.queryByRole("button", { name: "Start a new composition on the table" });
    expect(view.queryByRole("button", { name: /sort by/i })).toBeNull();
    expect(table()).toBeNull();

    fireEvent.click(view.getByLabelText("4 of Diamonds"));
    expect(
      view
        .getByRole("button", { name: "Discard 4 of Diamonds" })
        .closest("[data-card-motion-source]")
        ?.getAttribute("data-card-motion-source"),
    ).toBe("discard");
    expect(table()).toBeNull();
    fireEvent.click(view.getByLabelText("5 of Diamonds"));
    expect(view.queryByRole("button", { name: /^Discard/ })).toBeNull();
    expect(table()?.closest('[data-slot="game-board-table-region"]')).toBeTruthy();

    await chooseHandAction(view, "Clear selection");
    expect(table()).toBeNull();
    expect(view.container.querySelector('.hand-cell [aria-pressed="true"]')).toBeNull();
    expect(props.onDiscardCard).not.toHaveBeenCalled();
    expect(props.onPlayTableAndDiscard).not.toHaveBeenCalled();
  });

  it("keeps hand shortcuts local to the board and syncs settled sort order", () => {
    const props = options(
      makeGame([
        { rank: 4, suit: 1 },
        { rank: 5, suit: 1 },
        { rank: 6, suit: 1 },
      ]),
    );
    const sync = vi.fn();
    const view = render(<GameBoardView {...props} roomCode="HOTKEY" onSetHandOrder={sync} />);
    const press = (key: string, ctrlKey = false) => {
      fireEvent.keyDown(document.body, { key, ctrlKey });
      fireEvent.keyUp(document.body, { key, ctrlKey });
    };
    const card = view.getByLabelText("4 of Diamonds");
    fireEvent.click(card);
    press("Escape");
    expect(card.getAttribute("aria-pressed")).toBe("false");
    press("s");
    expect(handOrder()).toEqual(["6-1-1", "5-1-1", "4-1-1"]);
    expect(sync).toHaveBeenCalledWith(1, handOrder());
    for (const key of ["r", "z"]) {
      fireEvent.click(view.getByLabelText("4 of Diamonds"));
      fireEvent.click(view.getByLabelText("5 of Diamonds"));
      fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
      const field = document.body.appendChild(document.createElement("textarea"));
      fireEvent.keyDown(field, { key, ctrlKey: key === "z" });
      fireEvent.keyUp(field, { key, ctrlKey: key === "z" });
      field.remove();
      expect(handOrder()).toHaveLength(1);
      press(key, key === "z");
      expect(handOrder()).toHaveLength(3);
    }
  });

  it("tracks the opening target and only suggests a discard after a complete play", () => {
    const game = makeGame([
      { rank: 4, suit: 1 },
      { rank: 5, suit: 1 },
      { rank: 6, suit: 1 },
      { rank: 10, suit: 0 },
      { rank: 10, suit: 1 },
      { rank: 10, suit: 3 },
      { rank: 8, suit: 3 },
    ]);
    const props = options({
      ...game,
      players: game.players.map((player) => ({ ...player, hasOpened: false })),
    });
    const view = render(<GameBoardView {...props} />);
    const play = (labels: string[]) => {
      for (const label of labels) fireEvent.click(view.getByLabelText(label));
      fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    };
    play(["4 of Diamonds", "5 of Diamonds", "6 of Diamonds"]);
    expect(view.getByLabelText("4 cards")).toBeTruthy();
    expect(view.getByText("Need 25 pts")).toBeTruthy();
    expect(view.container.querySelector("[data-opening-state]")).toBeNull();
    play(["10 of Hearts", "10 of Diamonds", "10 of Spades"]);
    expect(view.getByLabelText("1 card")).toBeTruthy();
    expect(view.getByText("Choose a discard")).toBeTruthy();
    expect(
      view.container.querySelector('[data-opening-state="ready"] [data-draft-total]'),
    ).toBeTruthy();
    fireEvent.click(view.getByLabelText("10 of Spades"));
    expect(view.getByLabelText("2 cards")).toBeTruthy();
    expect(view.getByText("Need 5 pts")).toBeTruthy();
    expect(props.onPlayTableAndDiscard).not.toHaveBeenCalled();
  });

  it("won't prompt a discard for two incomplete high cards", () => {
    const game = makeGame([
      { rank: 11, suit: 0 },
      { rank: 12, suit: 0 },
      { rank: 13, suit: 0 },
    ]);
    const view = render(<GameBoardView {...options(game)} />);
    fireEvent.click(view.getByLabelText("J of Hearts"));
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(view.getByText("Select cards")).toBeTruthy();
  });

  it("sorts the hand descending by rank or by suit, keeping identical cards stable", async () => {
    const game = makeGame([
      { rank: 7, suit: 3 },
      { rank: 13, suit: 0 },
      { rank: 7, suit: 0 },
      { rank: 1, suit: 3 },
      { isJoker: true },
      { rank: 7, suit: 3 },
    ]);
    const view = render(<GameBoardView {...options(game)} roomCode="SORT" />);
    await chooseHandAction(view, "Sort by rank");
    expect(handOrder()).toEqual(["joker-1", "13-0-1", "7-3-1", "7-3-2", "7-0-1", "1-3-1"]);
    await chooseHandAction(view, "Sort by suit");
    expect(handOrder()).toEqual(["joker-1", "7-3-1", "7-3-2", "1-3-1", "13-0-1", "7-0-1"]);
  });

  it("tracks the taken discard through sorting and accepts an identical card in a draft", async () => {
    const game = makeGame([
      { rank: 7, suit: 3 },
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
      { rank: 8, suit: 0 },
      { rank: 7, suit: 3 },
    ]);
    const view = render(
      <GameBoardView {...options({ ...game, turn: { ...game.turn, mustUseDiscardDraw: true } })} />,
    );
    const marked = () => view.container.querySelector("[data-required]");
    const sevens = view.getAllByLabelText("7 of Spades");
    expect(marked()).toBe(sevens[1]!);
    await chooseHandAction(view, "Sort by rank");
    expect(marked()).toBe(sevens[1]!);
    expect(view.getByText("Play the discard")).toBeTruthy();
    fireEvent.click(sevens[1]!);
    expect(view.queryByRole("button", { name: "Discard" })).toBeNull();
    expect(view.container.querySelector(".pile-target")).toBeNull();
    fireEvent.click(sevens[1]!);
    fireEvent.click(view.getByLabelText("5 of Spades"));
    fireEvent.click(view.getByLabelText("6 of Spades"));
    fireEvent.click(sevens[0]!);
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(marked()).toBeNull();
    expect(view.getByText("Choose a discard")).toBeTruthy();
    await chooseHandAction(view, "Reset");
    expect(marked()).toBe(view.getAllByLabelText("7 of Spades")[1]!);
  });

  it.each([5, 7])("keeps the joker preview when dropped from hand onto %i", async (edge) => {
    const ranks = edge === 5 ? [5, 6, 7] : [7, 6, 5];
    const cards = ranks.map((rank) => ({ rank, suit: 3 }));
    const props = options(makeGame([...cards, { isJoker: true }, { rank: 2, suit: 0 }]));
    const view = render(<GameBoardView {...props} />);
    for (const rank of ranks) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    await flushDraftSync();
    await act(async () => dragStart("joker-1"));
    await act(async () => dragOver("joker-1", `${edge}-3-1`));
    const preview = {
      compositions: [expect.objectContaining({ cards: [{ isJoker: true }, ...cards] })],
    };
    // Local preview updates immediately without sending a mid-drag draft update.
    expect(
      Array.from(view.container.querySelectorAll(".table-draft [data-drag-id]"), (el) =>
        el.getAttribute("data-drag-id"),
      ),
    ).toContain("joker-1");
    await act(async () => dragEnd("joker-1", `${edge}-3-1`));
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith(preview);
  });

  it("moves a joker to the high end of a run using the displayed order", async () => {
    const cards = [7, 5, 6].map((rank) => ({ rank, suit: 3 }));
    const props = options(makeGame([...cards, { isJoker: true }, { rank: 2, suit: 0 }]));
    const view = render(<GameBoardView {...props} />);
    for (const name of ["7 of Spades", "5 of Spades", "6 of Spades", "Joker"])
      fireEvent.click(view.getByLabelText(name));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    const order = () =>
      Array.from(view.container.querySelectorAll(".table-draft [data-drag-id]"), (el) =>
        el.getAttribute("data-drag-id"),
      );
    expect(order()).toEqual(["7-3-1", "6-3-1", "5-3-1", "joker-1"]);
    await act(async () => dragStart("joker-1"));
    await act(async () => dragEnd("joker-1", "7-3-1"));
    expect(order()).toEqual(["joker-1", "7-3-1", "6-3-1", "5-3-1"]);
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith({
      compositions: [
        expect.objectContaining({ cards: [{ isJoker: true }, cards[0], cards[2], cards[1]] }),
      ],
    });
  });

  it("only sends staged cards, then submits a single play and discard", async () => {
    const run = [
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
      { rank: 7, suit: 3 },
    ];
    const queen = { rank: 12, suit: 0 };
    const props = options(makeGame([...run, { rank: 8, suit: 2 }, queen]));
    const view = render(<GameBoardView {...props} />);
    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({ compositions: [] });
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith({
      compositions: [expect.objectContaining({ cards: run })],
    });
    expect(
      Array.from(view.container.querySelectorAll("[data-composition-card-wrap]"), (el) =>
        el.getAttribute("data-card-rank"),
      ),
    ).toEqual(["7", "6", "5"]);
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Discard Q of Hearts" }));
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledExactlyOnceWith(
      { compositions: [{ cards: run }], additions: [], reclaims: [] },
      1,
      queen,
    );
    expect(props.onDiscardCard).not.toHaveBeenCalled();
  });

  it("discards across a draft without playing the discard or losing a staged addition", async () => {
    const run = [5, 6, 7].map((rank) => ({ rank, suit: 3 }));
    const addition = { rank: 8, suit: 0 };
    const discard = { rank: 12, suit: 1 };
    const props = options(
      makeGame([...run, addition, discard], {
        activeCompositions: [
          {
            type: "run",
            cards: [5, 6, 7].map((rank) => ({ rank, suit: 0 })),
            points: 18,
            complete: false,
          },
        ],
      }),
    );
    const view = render(<GameBoardView {...props} />);
    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    fireEvent.click(view.getByLabelText("8 of Hearts"));
    fireEvent.click(view.getByLabelText("Add to start of composition 1"));
    await act(async () => dragStart("12-1-1"));
    await act(async () => dragOver("12-1-1", "6-3-1"));
    await act(async () => dragEnd("12-1-1", "discard-pile"));
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledExactlyOnceWith(
      {
        compositions: [{ cards: run }],
        additions: [{ compositionIndex: 0, insertIndex: 3, cards: [addition] }],
        reclaims: [],
      },
      0,
      discard,
    );
    expect(props.onDiscardCard).not.toHaveBeenCalled();
    expect(handOrder()).toEqual(["12-1-1"]);
  });

  it("discards the selected occurrence even after sorting identical cards", async () => {
    const copy = { rank: 4, suit: 1 };
    const props = options(makeGame([copy, { rank: 13, suit: 3 }, copy, { rank: 1, suit: 0 }]));
    const view = render(<GameBoardView {...props} />);
    fireEvent.click(view.getAllByLabelText("4 of Diamonds")[1]!);
    await chooseHandAction(view, "Sort by rank");
    expect(view.getAllByLabelText("4 of Diamonds")[1]!.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(view.getByRole("button", { name: "Discard 4 of Diamonds" }));
    expect(props.onDiscardCard).toHaveBeenCalledExactlyOnceWith(2, copy);
    expect(props.onPlayTableAndDiscard).not.toHaveBeenCalled();
  });

  it("extends both ends of a descending run and submits additions in server order", async () => {
    const start = [
      { rank: 3, suit: 0 },
      { rank: 4, suit: 0 },
    ];
    const last = { rank: 12, suit: 0 };
    const props = options(
      makeGame([...start, { rank: 8, suit: 0 }, { rank: 9, suit: 0 }, last], {
        activeCompositions: [
          {
            type: "run",
            cards: [
              { rank: 5, suit: 0 },
              { rank: 6, suit: 0 },
              { rank: 7, suit: 0 },
            ],
            points: 18,
            complete: false,
          },
        ],
      }),
    );
    const view = render(<GameBoardView {...props} />);
    const add = () => {
      fireEvent.click(view.getByLabelText("4 of Hearts"));
      fireEvent.click(view.getByLabelText("3 of Hearts"));
      fireEvent.click(view.getByLabelText("Add to end of composition 1"));
      fireEvent.click(view.getByLabelText("9 of Hearts"));
      fireEvent.click(view.getByLabelText("8 of Hearts"));
      fireEvent.click(view.getByLabelText("Add to start of composition 1"));
    };
    add();
    expect(view.container.querySelectorAll(".hand-cell")).toHaveLength(1);
    expect(view.getByLabelText("1 card")).toBeTruthy();
    await chooseHandAction(view, "Reset");
    expect(view.getByLabelText("5 cards")).toBeTruthy();
    expect(view.container.querySelectorAll(".hand-cell")).toHaveLength(5);
    add();
    expect(
      Array.from(view.container.querySelectorAll("[data-composition-card-wrap]"), (el) =>
        el.getAttribute("data-card-rank"),
      ),
    ).toEqual(["9", "8", "7", "6", "5", "4", "3"]);
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Discard Q of Hearts" }));
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledExactlyOnceWith(
      {
        compositions: [],
        additions: [
          {
            compositionIndex: 0,
            insertIndex: 3,
            cards: [
              { rank: 8, suit: 0 },
              { rank: 9, suit: 0 },
            ],
          },
          { compositionIndex: 0, insertIndex: 0, cards: start },
        ],
        reclaims: [],
      },
      0,
      last,
    );
  });

  it("offers a matching joker replacement and never offers to discard the reclaimed joker", async () => {
    const props = options(
      makeGame(
        [
          { rank: 6, suit: 0 },
          { rank: 10, suit: 2 },
        ],
        {
          activeCompositions: [
            {
              type: "run",
              cards: [
                { rank: 5, suit: 0 },
                { isJoker: true },
                { rank: 7, suit: 0 },
                { rank: 8, suit: 0 },
              ],
              jokerRepresentations: { 1: [{ rank: 6, suit: 0 }] },
              points: 26,
              complete: false,
            },
          ],
        },
      ),
    );
    const view = render(<GameBoardView {...props} />);
    fireEvent.click(view.getByLabelText("10 of Clubs"));
    expect(view.queryByLabelText("Replace joker in composition 1")).toBeNull();
    expect(view.queryByLabelText("Add to end of composition 1")).toBeNull();
    await chooseHandAction(view, "Clear selection");
    fireEvent.click(view.getByLabelText("6 of Hearts"));
    fireEvent.click(view.getByLabelText("Replace joker in composition 1"));
    expect(view.getByLabelText("2 cards")).toBeTruthy();
    expect(
      Array.from(view.container.querySelectorAll("[data-composition-card-wrap]"), (el) =>
        el.getAttribute("data-card-rank"),
      ),
    ).toEqual(["8", "7", "6", "5"]);
    fireEvent.click(view.getByLabelText("Joker"));
    expect(view.queryByRole("button", { name: /^Discard/ })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(view.getByLabelText("1 card")).toBeTruthy();
    expect(props.onDiscardCard).not.toHaveBeenCalled();
  });

  it.each(["deck", "discard"] as const)("makes the %s caption part of the tap target", (source) => {
    const props = options(makeGame([{ rank: 7, suit: 1 }]));
    const view = render(
      <GameBoardView
        {...props}
        turnState={{ isMyTurn: true, canDrawDeck: true, canDrawDiscard: true, canDiscard: false }}
      />,
    );
    const pile = view.container.querySelector(`[data-card-motion-source="${source}"]`)!;
    const label = pile.querySelector("label")!;
    expect(label.control).toBe(pile.querySelector("button"));
    fireEvent.click(label);
    expect(props.onDrawFromDeck).toHaveBeenCalledTimes(source === "deck" ? 1 : 0);
    expect(props.onDrawFromDiscard).toHaveBeenCalledTimes(source === "discard" ? 1 : 0);
  });

  it("honors the available draw sources and clears the selection across turns", () => {
    const props = options(makeGame([{ rank: 8, suit: 0 }]));
    const view = render(
      <GameBoardView
        {...props}
        turnState={{ isMyTurn: true, canDrawDeck: false, canDrawDiscard: true, canDiscard: false }}
      />,
    );
    fireEvent.click(view.getByLabelText("Face-down card"));
    expect(props.onDrawFromDeck).not.toHaveBeenCalled();
    fireEvent.click(view.getByLabelText("2 of Hearts"));
    expect(props.onDrawFromDiscard).toHaveBeenCalledTimes(1);
    view.rerender(<GameBoardView {...props} />);
    fireEvent.click(view.getByLabelText("8 of Hearts"));
    expect(view.getByLabelText("8 of Hearts").getAttribute("aria-pressed")).toBe("true");
    view.rerender(
      <GameBoardView
        {...props}
        game={{ ...props.game, turn: { ...props.game.turn, number: 3 } }}
      />,
    );
    expect(view.getByLabelText("8 of Hearts").getAttribute("aria-pressed")).toBe("false");
  });
});
