// @vitest-environment jsdom
import type { ActionResult } from "@compositions/protocol";
import { createStore } from "@tanstack/store";
import { GameWebSocketContext } from "#/realtime/game-contexts";
import { initialLobbyState, type LobbyState } from "#/realtime/game-lobby-state";
import { boardDefaults, flushDraftSync, makeGame, mockBoardTimers } from "./test/board";
import {
  chooseHandAction,
  dragEnd,
  dragOver,
  dragStart,
  handOrder,
  pointer,
} from "./test/gestures";

const { act, fireEvent, render } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const gameCardModule = await import("#/game/cards/game-card");
const { GameBoardView } = await import("./board-view");

describe("GameBoardView draft returns", () => {
  it("opens a sortable hand gap while returning a draft card and restores order on reset", async () => {
    const view = render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
        ])}
      />,
    );

    await act(async () => dragStart("2-0-1"));
    await act(async () => dragEnd("new-composition-drop-zone"));
    await act(async () => dragStart("3-0-1"));
    await act(async () => dragEnd("2-0-1"));

    await act(async () => dragStart("2-0-1"));
    await act(async () => dragOver("1-0-1"));

    expect(
      view.container.querySelector('.card-in-flight[aria-hidden="true"] [data-card-rank="2"]'),
    ).toBeTruthy();
    expect(handOrder()).toEqual(["2-0-1", "1-0-1"]);

    await act(async () => dragEnd("1-0-1"));
    expect(view.container.querySelector(".card-in-flight")).toBeNull();
    expect(handOrder()).toEqual(["2-0-1", "1-0-1"]);

    await chooseHandAction(view, "Reset");

    expect(handOrder()).toEqual(["1-0-1", "2-0-1", "3-0-1"]);
  });
});

describe("GameBoardView draft synchronization", () => {
  it("debounces settled previews, skips mid-drag broadcasts, and clears drafts cleanly", async () => {
    mockBoardTimers();
    const game = makeGame([
      { rank: 5, suit: 1 },
      { rank: 6, suit: 1 },
      { rank: 7, suit: 1 },
    ]);
    const beforeDraw = { ...game, turn: { ...game.turn, hasDrawn: false } };
    const onUpdateTurnDrafts = vi.fn();
    const props = {
      ...boardDefaults(),
      onSetHandOrder: vi.fn(),
      onUpdateTurnDrafts,
    };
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
    await act(async () => dragEnd("new-composition-drop-zone"));
    expect(props.onSetHandOrder).toHaveBeenCalledExactlyOnceWith(1, []);
    await act(async () => vi.advanceTimersByTimeAsync(119));
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({
      compositions: [expect.objectContaining({ cards: [game.hand[0]] })],
    });

    view.rerender(<GameBoardView {...props} game={structuredClone(game)} />);
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    await act(async () => dragStart("6-1-1"));
    await act(async () => dragOver("5-1-1"));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

    await act(async () => fireEvent.pointerCancel(document, pointer));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);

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
    mockBoardTimers();
    const onUpdateTurnDrafts = vi.fn();
    render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame([
          { rank: 5, suit: 1 },
          { rank: 6, suit: 1 },
        ])}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({ compositions: [] });
  });

  it("cancels a pending draft update on immediate submit and resumes syncing if rejected", async () => {
    mockBoardTimers();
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
        {...boardDefaults()}
        game={makeGame([...run, extra, queen])}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
        onUpdateTurnDrafts={onUpdateTurnDrafts}
      />,
    );
    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Discard Q of Hearts" }));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    expect(onPlayTableAndDiscard).toHaveBeenCalledOnce();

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
    render(<GameBoardView {...boardDefaults()} game={game} onUpdateTurnDrafts={vi.fn()} />);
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
      await act(async () => dragOver(target));
    }
    const renderedSizes = cardRenderSpy.mock.calls.map(([props]) => props.size);
    expect(renderedSizes).not.toContain("hand");
    expect(renderedSizes).not.toContain("pile");

    await act(async () => dragOver("table-composition-edge-0-end"));
    expect(
      document.querySelector(
        '[data-drop-id="table-composition-edge-0-end"] .drop-marker[data-active]',
      ),
    ).toBeTruthy();
    await act(async () => fireEvent.pointerCancel(document, pointer));
    expect(document.querySelector(".drop-marker[data-active]")).toBeNull();
  });

  it("resynchronizes staged drafts and empty clears after a WebSocket reconnect", async () => {
    mockBoardTimers();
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
      ...boardDefaults(),
      onSetHandOrder: vi.fn(),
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

    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "disconnected" }));
    });
    await flushDraftSync();
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    act(() => {
      store.setState((s) => ({ ...s, connectionStatus: "connected" }));
    });
    await flushDraftSync();
    expect(props.onSetHandOrder).toHaveBeenCalledTimes(2);
    expect(onUpdateTurnDrafts).toHaveBeenCalledExactlyOnceWith({
      compositions: [expect.objectContaining({ cards: run })],
    });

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
