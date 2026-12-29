// @vitest-environment jsdom
import { HeaderTarget } from "#/components/header-tools";
import { compose } from "@compositions/game";
import { flushDraftSync, makeBoardProps, makeGame, mockBoardTimers } from "./test/board";
import {
  aimAt,
  chooseHandAction,
  dragEnd,
  dragOver,
  dragStart,
  handOrder,
  pointer,
} from "./test/gestures";

const { act, fireEvent, render } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameBoardView } = await import("./board-view");

describe("GameBoardView tap controls", () => {
  it.each(["touch", "mouse", "hold"])("targets the top card on %s", async (input) => {
    mockBoardTimers();
    const pointerType = input === "hold" ? "touch" : input;
    const view = render(
      <GameBoardView
        {...makeBoardProps(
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
    if (input === "hold") {
      expect(fireEvent.touchMove(under, { cancelable: true })).toBe(true);
      await act(async () => vi.advanceTimersByTimeAsync(180));
      expect(view.container.querySelector('.card-in-flight [data-card-rank="5"]')).toBeTruthy();
      expect(fireEvent.touchMove(under, { cancelable: true })).toBe(false);
      fireEvent.pointerCancel(document, tap);
      expect(fireEvent.touchMove(under, { cancelable: true })).toBe(true);
      return;
    }

    fireEvent.pointerUp(under, { ...tap, buttons: 0 });
    fireEvent.click(under, { ...tap, detail: 1 });
    expect(under.getAttribute("aria-pressed")).toBe("true");
    expect(top.getAttribute("aria-pressed")).toBe("true");
    expect(hit).toHaveBeenCalledWith(55, 640);
    fireEvent.click(under, { detail: 0 });
    expect(under.getAttribute("aria-pressed")).toBe("false");
  });

  it("uses the piles and table as destinations", async () => {
    const props = makeBoardProps(
      makeGame([
        { rank: 4, suit: 1 },
        { rank: 5, suit: 1 },
        { rank: 6, suit: 1 },
      ]),
    );
    const view = render(<GameBoardView {...props} />);
    const table = () =>
      view.queryByRole("button", { name: "Start a new composition on the table" });
    expect(view.getByRole("button", { name: "Sort by rank" })).toBeTruthy();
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

  it("keeps Sort in the toolbar without showing history buttons during edits", () => {
    const header = document.createElement("div");
    const game = makeGame([4, 5, 6].map((rank) => ({ rank, suit: 1 })));
    const view = render(
      <HeaderTarget value={header}>
        <GameBoardView {...makeBoardProps(game)} />
      </HeaderTarget>,
    );
    fireEvent.click(header.querySelector('[aria-label="Sort by rank"]')!);
    expect(handOrder()).toEqual(["6-1-1", "5-1-1", "4-1-1"]);
    fireEvent.click(view.getByLabelText("4 of Diamonds"));
    fireEvent.click(view.getByLabelText("5 of Diamonds"));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(view.queryByRole("button", { name: /^(Sort by|Undo|Redo)/ })).toBeNull();
    expect(header.querySelector('[aria-label="Undo"], [aria-label="Redo"]')).toBeNull();
    expect(header.querySelector('[aria-label="Sort by suit"]')).toBeTruthy();
  });

  it("keeps hand shortcuts local to the board and syncs settled sort order", () => {
    const props = makeBoardProps(
      makeGame([
        { rank: 4, suit: 1 },
        { rank: 5, suit: 1 },
        { rank: 6, suit: 1 },
      ]),
    );
    const sync = vi.fn();
    const view = render(<GameBoardView {...props} onSetHandOrder={sync} />);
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

  it("shows opening progress but only flags a shortfall after discard", async () => {
    const game = makeGame([
      { rank: 4, suit: 1 },
      { rank: 5, suit: 1 },
      { rank: 6, suit: 1 },
      { rank: 10, suit: 0 },
      { rank: 10, suit: 1 },
      { rank: 10, suit: 3 },
      { rank: 8, suit: 3 },
    ]);
    const props = makeBoardProps({
      ...game,
      players: game.players.map((player) => ({ ...player, hasOpened: false })),
    });
    props.onPlayTableAndDiscard.mockResolvedValue({ ok: false });
    const view = render(<GameBoardView {...props} />);
    const play = (labels: string[]) => {
      for (const label of labels) fireEvent.click(view.getByLabelText(label));
      fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    };
    play(["4 of Diamonds", "5 of Diamonds", "6 of Diamonds"]);
    expect(view.getByLabelText("4 cards")).toBeTruthy();
    expect(view.container.querySelector("[data-draft-total]")).toBeTruthy();
    expect(view.queryByText("Need 25 pts")).toBeNull();
    expect(view.container.querySelector('[data-opening-state="short"]')).toBeNull();
    fireEvent.click(view.getByLabelText("8 of Spades"));
    expect(view.queryByText("Need 25 pts")).toBeNull();
    await act(async () =>
      fireEvent.click(view.getByRole("button", { name: "Discard 8 of Spades" })),
    );
    expect(view.getByText("Need 25 pts")).toBeTruthy();
    expect(view.container.querySelector('[data-opening-state="short"]')).toBeTruthy();
    play(["10 of Hearts", "10 of Diamonds", "10 of Spades"]);
    expect(view.queryByText("Need 25 pts")).toBeNull();
    expect(view.getByLabelText("1 card")).toBeTruthy();
    expect(view.getByText("Choose a discard")).toBeTruthy();
    expect(
      view.container.querySelector('[data-opening-state="ready"] [data-draft-total]'),
    ).toBeTruthy();
    fireEvent.click(view.getByLabelText("10 of Spades"));
    expect(view.getByLabelText("2 cards")).toBeTruthy();
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledTimes(1);
  });

  it("lets a player temporarily stage their entire hand without a warning", () => {
    const props = makeBoardProps(makeGame([4, 5, 6].map((rank) => ({ rank, suit: 1 }))));
    const view = render(<GameBoardView {...props} />);
    for (const rank of [4, 5, 6]) fireEvent.click(view.getByLabelText(rank + " of Diamonds"));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(handOrder()).toHaveLength(0);
    expect(view.queryByText("Choose a discard")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    expect(props.onPlayTableAndDiscard).not.toHaveBeenCalled();
  });

  it("waits for a rejected discard before flagging an incomplete group", async () => {
    const game = makeGame([
      { rank: 11, suit: 0 },
      { rank: 12, suit: 0 },
      { rank: 13, suit: 0 },
    ]);
    const props = makeBoardProps(game);
    props.onPlayTableAndDiscard.mockResolvedValue({ ok: false });
    const view = render(<GameBoardView {...props} />);
    fireEvent.click(view.getByLabelText("J of Hearts"));
    fireEvent.click(view.getByLabelText("Q of Hearts"));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    expect(view.queryByText("Choose a discard")).toBeNull();
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    fireEvent.click(view.getByLabelText("K of Hearts"));
    await act(async () =>
      fireEvent.click(view.getByRole("button", { name: "Discard K of Hearts" })),
    );
    expect(view.getByText("Use at least 3 cards per group")).toBeTruthy();
    expect(view.container.querySelector('.table-draft[aria-invalid="true"]')).toBeTruthy();
    fireEvent.click(view.getByLabelText("J of Hearts"));
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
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
    const view = render(<GameBoardView {...makeBoardProps(game)} />);
    fireEvent.click(view.getByRole("button", { name: "Sort by rank" }));
    expect(handOrder()).toEqual(["joker-1", "13-0-1", "7-3-1", "7-3-2", "7-0-1", "1-3-1"]);
    fireEvent.click(view.getByRole("button", { name: "Sort by suit" }));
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
      <GameBoardView
        {...makeBoardProps({ ...game, turn: { ...game.turn, mustUseDiscardDraw: true } })}
      />,
    );
    const marked = () => view.container.querySelector("[data-required]");
    const sevens = view.getAllByLabelText("7 of Spades");
    expect(marked()).toBe(sevens[1]!);
    fireEvent.click(view.getByRole("button", { name: "Sort by rank" }));
    expect(marked()).toBe(sevens[1]!);
    expect(marked()?.getAttribute("aria-description")).toBe("Taken from the discard pile");
    expect(view.queryByText("Play the 7 of Spades you picked up")).toBeNull();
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

  it.each([
    [5, [5, 6, 7]],
    [5, [7, 6, 5]],
    [7, [5, 6, 7]],
    [7, [7, 6, 5]],
  ] as const)(
    "keeps the joker on the displayed %i end of a run selected as %j",
    async (edge, ranks) => {
      mockBoardTimers();
      const cards = ranks.map((rank) => ({ rank, suit: 3 }));
      const props = makeBoardProps(makeGame([...cards, { isJoker: true }, { rank: 2, suit: 0 }]));
      const view = render(<GameBoardView {...props} />);
      for (const rank of ranks) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
      fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
      await flushDraftSync();
      await act(async () => dragStart("joker-1"));
      await act(async () => dragOver(`${edge}-3-1`));
      const preview = {
        compositions: [
          expect.objectContaining({
            cards: [{ isJoker: true }, ...(ranks[0] === edge ? cards : cards.toReversed())],
          }),
        ],
      };
      expect(
        Array.from(view.container.querySelectorAll(".table-draft [data-drag-id]"), (el) =>
          el.getAttribute("data-drag-id"),
        ),
      ).toEqual(
        edge === 5
          ? ["7-3-1", "6-3-1", "5-3-1", "joker-1"]
          : ["joker-1", "7-3-1", "6-3-1", "5-3-1"],
      );
      await act(async () => dragEnd(`${edge}-3-1`));
      await flushDraftSync();
      expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith(preview);
    },
  );

  it("keeps the insertion when a row widens under a stationary pointer", async () => {
    mockBoardTimers();
    const cards = [5, 6, 7, 9].map((rank) => ({ rank, suit: 3 }));
    const props = makeBoardProps(makeGame(cards));
    const view = render(<GameBoardView {...props} />);
    for (const rank of [5, 6, 7]) fireEvent.click(view.getByLabelText(`${rank} of Spades`));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    const order = () =>
      Array.from(
        view.container.querySelectorAll<HTMLElement>("[data-draft-slot]"),
        (el) => el.dataset.dropId,
      );
    await act(async () => dragStart("9-3-1"));
    const point = aimAt("7-3-1");
    await act(async () => dragOver("7-3-1"));
    const preview = ["9-3-1", "7-3-1", "6-3-1", "5-3-1"];
    expect(order()).toEqual(preview);
    // The preview has moved a different slot underneath the same pointer.
    aimAt("6-3-1");
    fireEvent.pointerUp(document, { ...point, buttons: 0 });
    expect(order()).toEqual(preview);
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith({
      compositions: [expect.objectContaining({ cards: cards.toReversed() })],
    });
  });

  it("moves a joker to the high end of a run using the displayed order", async () => {
    mockBoardTimers();
    const cards = [7, 5, 6].map((rank) => ({ rank, suit: 3 }));
    const props = makeBoardProps(makeGame([...cards, { isJoker: true }, { rank: 2, suit: 0 }]));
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
    await act(async () => dragOver("7-3-1"));
    expect(view.container.querySelector("[data-draft-gap]")?.getAttribute("data-drop-id")).toBe(
      "7-3-1",
    );
    expect(view.container.querySelectorAll('[data-shift="right"]')).toHaveLength(3);
    await act(async () => dragEnd("7-3-1"));
    expect(order()).toEqual(["joker-1", "7-3-1", "6-3-1", "5-3-1"]);
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).toHaveBeenLastCalledWith({
      compositions: [
        expect.objectContaining({ cards: [{ isJoker: true }, cards[0], cards[2], cards[1]] }),
      ],
    });
  });

  it("keeps a touch drag alive when the original hand button is removed, and cancels cleanly", async () => {
    mockBoardTimers();
    const props = makeBoardProps(makeGame([5, 6, 9].map((rank) => ({ rank, suit: 3 }))));
    const view = render(<GameBoardView {...props} />);
    for (const name of ["5 of Spades", "6 of Spades"]) fireEvent.click(view.getByLabelText(name));
    fireEvent.click(view.getByRole("button", { name: "Start a new composition on the table" }));
    await flushDraftSync();
    props.onUpdateTurnDrafts.mockClear();
    const source = view.getByLabelText("9 of Spades");
    const touch = { ...pointer, pointerType: "touch" };
    fireEvent.pointerDown(source, touch);
    await act(async () => vi.advanceTimersByTimeAsync(180));
    await act(async () => {
      fireEvent.pointerMove(document, { ...aimAt("5-3-1"), pointerType: "touch" });
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(source.isConnected).toBe(false);
    expect(fireEvent.touchMove(source, { cancelable: true })).toBe(false);
    fireEvent.pointerCancel(document, touch);
    expect(fireEvent.touchMove(source, { cancelable: true })).toBe(true);
    expect(handOrder()).toEqual(["9-3-1"]);
    expect(view.container.querySelector("[data-draft-gap]")).toBeNull();
    await flushDraftSync();
    expect(props.onUpdateTurnDrafts).not.toHaveBeenCalled();
  });

  it("only sends staged cards, then submits a single play and discard", async () => {
    mockBoardTimers();
    const run = [
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
      { rank: 7, suit: 3 },
    ];
    const queen = { rank: 12, suit: 0 };
    const props = makeBoardProps(makeGame([...run, { rank: 8, suit: 2 }, queen]));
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
    const props = makeBoardProps(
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
    await act(async () => dragOver("6-3-1"));
    await act(async () => dragEnd("discard-pile"));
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
    const props = makeBoardProps(
      makeGame([copy, { rank: 13, suit: 3 }, copy, { rank: 1, suit: 0 }]),
    );
    const view = render(<GameBoardView {...props} />);
    fireEvent.click(view.getAllByLabelText("4 of Diamonds")[1]!);
    fireEvent.click(view.getByRole("button", { name: "Sort by rank" }));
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
    const props = makeBoardProps(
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

  it("shows a reclaim + only for a matching drag and clears it after the swap", async () => {
    const run = compose([{ rank: 8, suit: 1 }, { isJoker: true }, { rank: 10, suit: 1 }])!;
    const game = makeGame(
      [
        { rank: 9, suit: 1 },
        { rank: 9, suit: 2 },
      ],
      {
        activeCompositions: [run],
      },
    );
    const view = render(<GameBoardView {...makeBoardProps(game)} />);
    const target = "table-composition-joker-0-1";
    const marker = () =>
      view.container.querySelector(`[data-drop-id="${target}"] .drop-marker[data-visible]`);

    await act(async () => dragStart("9-2-1"));
    await act(async () => dragOver(target));
    expect(marker()).toBeNull();
    await act(async () => fireEvent.pointerCancel(document, pointer));

    await act(async () => dragStart("9-1-1"));
    await act(async () => dragOver("table-composition-0"));
    expect(marker()?.textContent).toBe("+");
    expect(marker()?.hasAttribute("data-active")).toBe(false);
    await act(async () => dragOver(target));
    expect(marker()?.hasAttribute("data-active")).toBe(true);
    await act(async () => dragEnd(target));
    expect(marker()).toBeNull();
    expect(view.getByLabelText("Joker")).toBeTruthy();
  });

  it("offers a set joker after staging the third suit, keeping its original drop index", async () => {
    const ace = (suit: number) => ({ rank: 1, suit });
    const set = compose([ace(0), ace(1), { isJoker: true }], "set")!;
    const game = makeGame([ace(2), ace(3)], { activeCompositions: [set] });
    const view = render(<GameBoardView {...makeBoardProps(game)} />);
    await act(async () => dragStart("1-2-1"));
    await act(async () => dragEnd("table-composition-edge-0-start"));
    await act(async () => dragStart("1-3-1"));
    const target = "table-composition-joker-0-2";
    await act(async () => dragOver(target));
    expect(
      view.container.querySelector(`[data-drop-id="${target}"] .drop-marker[data-active]`),
    ).toBeTruthy();
    await act(async () => dragEnd(target));
    expect(view.getByLabelText("Joker")).toBeTruthy();
  });

  it("offers a matching joker replacement and never offers to discard the reclaimed joker", async () => {
    const props = makeBoardProps(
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
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    expect(props.onDiscardCard).not.toHaveBeenCalled();
  });

  it.each(["deck", "discard"] as const)("makes the %s caption part of the tap target", (source) => {
    const props = makeBoardProps(makeGame([{ rank: 7, suit: 1 }]));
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
    const props = makeBoardProps(makeGame([{ rank: 8, suit: 0 }]));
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
