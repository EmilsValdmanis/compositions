// @vitest-environment jsdom
import { applyUtilityStyles } from "#/test/utility-styles";
import type { ComponentProps } from "react";
import {
  boardDefaults,
  flushDraftSync,
  makeBoardProps,
  makeGame,
  mockBoardTimers,
  toastInfoMock,
} from "./test/board";
import { dragEnd, dragOver, dragStart, handOrder, pointer } from "./test/gestures";

const { act, fireEvent, render } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameBoardView } = await import("./board-view");

describe("GameBoardView drag sensors", () => {
  it("draws once when a touch hold releases in place before the server replies", async () => {
    vi.useFakeTimers();
    const onDrawFromDeck = vi.fn();
    const initial = makeGame([{ rank: 9, suit: 0 }]);
    initial.turn.hasDrawn = false;
    const view = render(
      <GameBoardView
        {...boardDefaults()}
        game={initial}
        turnState={{
          isMyTurn: true,
          canDrawDeck: true,
          canDrawDiscard: false,
          canDiscard: false,
        }}
        onDrawFromDeck={onDrawFromDeck}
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
    fireEvent.pointerDown(pile, held);
    fireEvent.pointerUp(pile, held);
    fireEvent.click(pile, { detail: 1 });
    expect(onDrawFromDeck).toHaveBeenCalledTimes(2);
  });

  it("restricts drag scrolling to the hand and table and requires a deliberate hold on touch", async () => {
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
    const scroll = [...scrollers].find((zone) => zone.contains(card))!;
    const fan = scroll.firstElementChild!;
    await applyUtilityStyles(scroll, fan);
    expect(getComputedStyle(scroll).overflowX).toBe("auto");
    expect(getComputedStyle(fan).width).toBe("max-content");
    expect(getComputedStyle(fan).marginInline).toBe("auto");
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
      ...boardDefaults(),
      game: initialGame,
      turnState: {
        canDrawDeck: true,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: true,
      },
      onDrawFromDeck,
    };

    const view = render(<GameBoardView {...boardProps} />);

    await act(async () => dragStart("draw-pile"));
    await act(async () => dragOver("5-3-1"));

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

    await act(async () => dragEnd("5-3-1"));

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
      ...boardDefaults(),
      game: initialGame,
      turnState: {
        canDrawDeck: true,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: true,
      },
    };

    const view = render(<GameBoardView {...boardProps} />);
    await act(async () => dragStart("draw-pile"));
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

describe("GameBoardView hand ordering", () => {
  it("restores hand order when a reordered card is dropped outside the board", async () => {
    const onDiscardCard = vi.fn();
    const onPlayTableAndDiscard = vi.fn();
    render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
        ])}
        onDiscardCard={onDiscardCard}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
      />,
    );
    await act(async () => dragStart("2-0-1"));
    await act(async () => dragOver("1-0-1"));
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
      <GameBoardView {...boardDefaults()} game={makeGame([{ isJoker: true }, ...cards])} />,
    );

    await act(async () => dragStart("joker-1"));
    await act(async () => dragOver("12-0-1"));
    await act(async () => dragOver("12-0-1"));

    const fan = view.container.querySelector<HTMLElement>(".hand-fan")!;
    expect(fan.style.getPropertyValue("--columns")).toBe("13");
    expect(handOrder()).toEqual([...cards.map(({ rank }) => `${rank}-0-1`), "joker-1"]);
    await act(async () => dragEnd("12-0-1"));
    expect(handOrder().at(-1)).toBe("joker-1");
  });

  async function startSpadeDraft() {
    const props = makeBoardProps(makeGame([5, 6, 7].map((rank) => ({ rank, suit: 3 }))));
    render(<GameBoardView {...props} />);
    await act(async () => dragStart("5-3-1"));
    await act(async () => dragEnd("new-composition-drop-zone"));
    await act(async () => dragStart("6-3-1"));
    await act(async () => dragEnd("5-3-1"));
    return props.onUpdateTurnDrafts;
  }

  it("opens a sortable composition gap as a hand card first enters it", async () => {
    mockBoardTimers();
    const onUpdateTurnDrafts = await startSpadeDraft();
    await flushDraftSync();

    onUpdateTurnDrafts.mockClear();

    await act(async () => dragStart("7-3-1"));
    await act(async () => dragOver("5-3-1"));

    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();
    const draft = document.querySelector(".table-draft")!;
    expect(draft.querySelectorAll("[data-draft-slot]")).toHaveLength(3);

    // The 5 moved when the gap opened. Moving to its new slot is a
    // distinct gesture even though it has the same card key as before.
    expect(draft.querySelector("[data-draft-gap]")?.getAttribute("data-drop-id")).toBe("7-3-1");
    await act(async () => dragOver("5-3-1"));
    expect(draft.querySelector("[data-draft-gap]")?.getAttribute("data-drop-id")).toBe("5-3-1");
    expect(draft.querySelectorAll('[data-shift="left"]')).toHaveLength(2);
    await act(async () => dragOver("6-3-1"));
    await act(async () => dragOver("5-3-1"));
    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    await act(async () => dragEnd("5-3-1"));
    await flushDraftSync();
    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);
  });

  it("slides the cards around fixed slots, then commits the visible gap once on drop", async () => {
    mockBoardTimers();
    const onUpdateTurnDrafts = await startSpadeDraft();
    await act(async () => dragStart("7-3-1"));
    await act(async () => dragEnd("6-3-1"));
    await flushDraftSync();

    onUpdateTurnDrafts.mockClear();
    await act(async () => dragStart("5-3-1"));
    const slots = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-draft-slot]"), (slot) => [
        slot.dataset.dropId,
        slot.dataset.draftGap ? "gap" : slot.dataset.shift,
      ]);
    await act(async () => dragOver("7-3-1"));
    expect(slots()).toEqual([
      ["7-3-1", "gap"],
      ["6-3-1", "right"],
      ["5-3-1", undefined],
    ]);
    await act(async () => dragOver("6-3-1"));
    expect(slots()).toEqual([
      ["7-3-1", undefined],
      ["6-3-1", "gap"],
      ["5-3-1", undefined],
    ]);
    await act(async () => dragOver("7-3-1"));

    expect(onUpdateTurnDrafts).not.toHaveBeenCalled();

    await act(async () => dragEnd("7-3-1"));
    expect(slots()).toEqual([
      ["5-3-1", undefined],
      ["7-3-1", undefined],
      ["6-3-1", undefined],
    ]);
    await flushDraftSync();

    expect(onUpdateTurnDrafts).toHaveBeenCalledTimes(1);
    expect(onUpdateTurnDrafts.mock.calls[0]?.[0].compositions[0]?.cards).toEqual([
      { rank: 5, suit: 3 },
      { rank: 7, suit: 3 },
      { rank: 6, suit: 3 },
    ]);
  });
});
