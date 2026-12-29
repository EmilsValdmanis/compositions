// @vitest-environment jsdom
import { compose, joker, type Card } from "@compositions/game";
import { makeBoardProps, makeGame } from "./test/board";
import { dragStart, dragEnd, dragOver, handOrder, historyShortcut, pointer } from "./test/gestures";

const { act, fireEvent, render } = await import("@testing-library/react");
const { describe, expect, it } = await import("bun:test");
const { GameBoardView } = await import("./board-view");

const heart = (rank: number): Card => ({ rank, suit: 0 });
const run = [5, 6, 7].map(heart);
const spare = { rank: 12, suit: 1 };
function table(hand: Card[], cards = run) {
  const props = makeBoardProps(
    makeGame([...hand, spare], { activeCompositions: [compose(cards)!] }),
  );
  const view = render(<GameBoardView {...props} />);
  const click = (name: string) => fireEvent.click(view.getByRole("button", { name }));
  const face = () => view.container.querySelector("[data-place-composition]");
  const play = () => fireEvent.click(face()!);
  const select = (...ranks: number[]) => {
    for (const rank of ranks) click(rank + " of Hearts");
  };
  const ranks = () =>
    Array.from(
      view.container.querySelectorAll(".composition-row [data-composition-card-wrap]"),
      (el) => Number(el.getAttribute("data-card-rank")),
    );
  return { view, props, select, click, face, play, ranks };
}

describe("Table placement", () => {
  it("offers only the matching end, and orders a shuffled selection across both ends in one edit", () => {
    const { view, props, select, click, play } = table([3, 4, 8, 9].map(heart));
    select(8);
    expect(view.getByLabelText("Add to start of composition 1")).toBeTruthy();
    expect(view.queryByLabelText("Add to end of composition 1")).toBeNull();
    select(3, 9, 4);
    play();
    expect(handOrder()).toEqual(["12-1-1"]);
    historyShortcut("undo");
    expect(handOrder()).toHaveLength(5);
    historyShortcut("redo");
    click("Q of Diamonds");
    click("Discard Q of Diamonds");
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledExactlyOnceWith(
      {
        compositions: [],
        reclaims: [],
        additions: [
          { compositionIndex: 0, insertIndex: 3, cards: [heart(8), heart(9)] },
          { compositionIndex: 0, insertIndex: 0, cards: [heart(3), heart(4)] },
        ],
      },
      0,
      spare,
    );
  });

  it("accepts a high ace without wrapping past it", () => {
    const { view, click, play } = table([heart(1), heart(2)], [11, 12, 13].map(heart));
    click("A of Hearts");
    expect(view.queryByLabelText("Add to end of composition 1")).toBeNull();
    play();
    fireEvent.click(view.container.querySelector('[data-hand-key="2-0-1"] button')!);
    expect(view.queryByLabelText("Add to start of composition 1")).toBeNull();
  });

  it("puts a low ace on the right of a descending run", () => {
    const { view, click, play } = table([heart(1)], [2, 3, 4].map(heart));
    click("A of Hearts");
    expect(view.queryByLabelText("Add to start of composition 1")).toBeNull();
    expect(view.getByLabelText("Add to end of composition 1")).toBeTruthy();
    play();
    expect(handOrder()).toEqual(["12-1-1"]);
  });

  it("offers a tap on a set only for a missing suit", () => {
    const { view, click, face, play } = table(
      [{ rank: 7, suit: 3 }, heart(7)],
      [0, 1, 2].map((suit) => ({ rank: 7, suit })),
    );
    const copy = view.getByRole("button", { name: "7 of Hearts" });
    fireEvent.click(copy);
    expect(face()).toBeNull();
    fireEvent.click(copy);
    click("7 of Spades");
    play();
    expect(handOrder()).toEqual(["7-0-1", "12-1-1"]);
  });

  it("offers a real choice for jokers and keeps the selected end", () => {
    const { view, click, face, props } = table([joker]);
    click("Joker");
    expect(face()).toBeNull();
    expect(view.getByLabelText("Add to start of composition 1")).toBeTruthy();
    click("Add to end of composition 1");
    click("Q of Diamonds");
    click("Discard Q of Diamonds");
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledWith(
      expect.objectContaining({
        additions: [{ compositionIndex: 0, insertIndex: 0, cards: [joker] }],
      }),
      0,
      spare,
    );
  });

  it.each(["table-composition-0", "8-0-1"])(
    "places a staged card at its legal end when dropped on %s",
    async (target) => {
      const { view, select, play, ranks } = table([heart(8), heart(4)]);
      select(8);
      play();
      await act(async () => dragStart("4-0-1"));
      await act(async () => dragEnd("new-composition-drop-zone"));
      await act(async () => dragStart("4-0-1"));
      await act(async () => dragEnd(target));
      expect(handOrder()).toEqual(["12-1-1"]);
      expect(ranks()).toEqual([8, 7, 6, 5, 4]);
      historyShortcut("undo");
      expect(view.container.querySelector(".table-draft [data-card-rank='4']")).toBeTruthy();
    },
  );

  it("repairs an out-of-order addition by tapping the missing rank", async () => {
    const { view, select, play, ranks } = table([heart(8), heart(9)]);
    await act(async () => dragStart("9-0-1"));
    await act(async () => dragEnd("table-composition-edge-0-start"));
    expect(view.queryByText(/consecutive ranks/)).toBeNull();
    select(8);
    play();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    expect(ranks()).toEqual([9, 8, 7, 6, 5]);
    historyShortcut("undo");
    expect(view.queryByText(/consecutive ranks/)).toBeNull();
  });

  it("reclaims the original joker after adding a low card to a run", () => {
    const { select, play, click, props } = table([heart(4), heart(6)], [heart(5), joker, heart(7)]);
    select(4);
    play();
    select(6);
    play();
    expect(handOrder()).toEqual(["12-1-1", "reclaimed-joker-0-1"]);
    click("Q of Diamonds");
    click("Discard Q of Diamonds");
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledWith(
      expect.objectContaining({
        reclaims: [{ compositionIndex: 0, jokerIndex: 1, replacementCard: heart(6) }],
      }),
      0,
      spare,
    );
  });
});

describe("Draft edits", () => {
  it("steps back through a reused joker and its reclaim and restores both", () => {
    const { select, click, play, view } = table(
      [heart(6), heart(9), heart(11)],
      [heart(5), joker, heart(7)],
    );
    select(6);
    play();
    click("Joker");
    select(9);
    click("J of Hearts");
    click("Start a new composition on the table");
    expect(handOrder()).toEqual(["12-1-1"]);
    historyShortcut("undo");
    expect(handOrder()).toContain("reclaimed-joker-0-1");
    historyShortcut("undo");
    expect(handOrder()).toEqual(["6-0-1", "9-0-1", "11-0-1", "12-1-1"]);
    historyShortcut("redo");
    expect(handOrder()).toContain("reclaimed-joker-0-1");
    historyShortcut("redo");
    expect(handOrder()).toEqual(["12-1-1"]);
    expect(view.container.querySelectorAll(".table-draft [data-draft-slot]")).toHaveLength(3);
  });

  it("undoes a reset as a single edit", () => {
    const { select, play } = table([heart(4), heart(8)]);
    select(4);
    play();
    select(8);
    play();
    fireEvent.keyDown(document.body, { key: "r" });
    fireEvent.keyUp(document.body, { key: "r" });
    expect(handOrder()).toHaveLength(3);
    historyShortcut("undo");
    expect(handOrder()).toEqual(["12-1-1"]);
    historyShortcut("undo");
    expect(handOrder()).toEqual(["8-0-1", "12-1-1"]);
  });

  it("keeps redo on cancel, clears it on a new edit, and expires history on the next turn", async () => {
    const { view, props, select, play } = table([heart(8), heart(4), heart(9)]);
    await act(async () => dragStart("9-0-1"));
    await act(async () => dragEnd("new-composition-drop-zone"));
    select(8);
    play();
    historyShortcut("undo");
    await act(async () => dragStart("4-0-1"));
    await act(async () => dragOver("9-0-1"));
    expect(handOrder()).toEqual(["8-0-1", "12-1-1"]);
    fireEvent.pointerCancel(document, pointer);
    historyShortcut("redo");
    expect(handOrder()).toEqual(["4-0-1", "12-1-1"]);
    historyShortcut("undo");
    select(4);
    play();
    historyShortcut("redo");
    expect(handOrder()).toEqual(["8-0-1", "12-1-1"]);
    view.rerender(
      <GameBoardView
        {...props}
        game={{ ...props.game, turn: { ...props.game.turn, number: 4 } }}
      />,
    );
    historyShortcut("undo");
    expect(handOrder()).toHaveLength(4);
  });

  it("outlines only the bad addition on rejection and clears it on undo", async () => {
    const { view, select, play, click, props } = table([heart(8), { rank: 9, suit: 1 }]);
    select(8);
    play();
    await act(async () => dragStart("9-1-1"));
    await act(async () => dragEnd("table-composition-edge-0-start"));
    expect(view.queryByText("Match the suit of the run")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    props.onPlayTableAndDiscard.mockResolvedValue({ ok: false });
    click("Q of Diamonds");
    await act(async () => click("Discard Q of Diamonds"));
    expect(view.getByText("Match the suit of the run")).toBeTruthy();
    expect(view.getByLabelText("9 of Diamonds").getAttribute("aria-invalid")).toBe("true");
    expect(view.getByLabelText("8 of Hearts").hasAttribute("aria-invalid")).toBe(false);
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledTimes(1);
    historyShortcut("undo");
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    expect(handOrder()).toEqual(["9-1-1", "12-1-1"]);
    historyShortcut("redo");
    expect(view.queryByText("Match the suit of the run")).toBeNull();
  });

  it("flags a gapped draft after discard and clears the warning when the gap is filled", async () => {
    const { view, props, select, click } = table([8, 9, 10, 11].map(heart));
    select(8, 10);
    click("J of Hearts");
    click("Start a new composition on the table");
    props.onPlayTableAndDiscard.mockResolvedValue({ ok: false });
    click("Q of Diamonds");
    expect(view.queryByLabelText("Add to draft 1")).toBeNull();
    await act(async () => click("Discard Q of Diamonds"));
    expect(view.container.querySelector(".table-draft[aria-invalid=true]")).toBeTruthy();
    expect(view.getByText(/consecutive ranks/)).toBeTruthy();
    select(9);
    click("Add to draft 1");
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
    expect(view.getByText("Choose a discard")).toBeTruthy();
  });

  it("ignores a late discard rejection after the player starts editing a different draft", async () => {
    const { view, props, select, click } = table([8, 9, 10].map(heart));
    const reply = Promise.withResolvers<{ ok: false }>();
    props.onPlayTableAndDiscard.mockReturnValue(reply.promise);
    select(8, 10);
    click("Start a new composition on the table");
    click("Q of Diamonds");
    click("Discard Q of Diamonds");
    expect(props.onPlayTableAndDiscard).toHaveBeenCalledOnce();
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    click("10 of Hearts");
    await act(async () => reply.resolve({ ok: false }));
    expect(view.queryByText("Use at least 3 cards per group")).toBeNull();
    expect(view.container.querySelector("[aria-invalid]")).toBeNull();
  });
});
