// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "bun:test";

import { applyUtilityStyles } from "#/test/utility-styles";
import { BoardDrag, createDragStore } from "#/game/board/drag/drag-store";
import { DRAW_DRAG_IDS } from "#/game/board/drag/drop-targets";
import { DrawCard } from "#/game/board/drag/card-input";
import { GameCard } from "./game-card";
import { reducedMotion } from "#/lib/preferences";
import { getLocale, overwriteGetLocale } from "#/paraglide/runtime.js";

const originalGetLocale = getLocale;

afterEach(() => {
  overwriteGetLocale(originalGetLocale);
  reducedMotion.set("false");
  cleanup();
});

describe("GameCard", () => {
  it("protects the printed J from translation while localizing the suit in Latvian", () => {
    overwriteGetLocale(() => "lv");
    const view = render(<GameCard card={{ rank: 11, suit: 1 }} />);

    const jack = view.getByLabelText("Kārava J");
    const rank = view.getByText("J");
    expect(jack.contains(rank)).toBe(true);
    expect(rank.getAttribute("translate")).toBe("no");
  });

  it("keeps activity labels outside the hidden artwork", async () => {
    const view = render(
      <GameCard
        card={{ rank: 11, suit: 1 }}
        decoration={{ highlight: "addition", label: <span>Add</span> }}
      />,
    );

    const card = view.getByLabelText("J of Diamonds");
    const label = view.getByText("Add");
    await applyUtilityStyles(card);
    const style = getComputedStyle(card);
    expect(style.isolation).toBe("isolate");
    expect(style.overflowY).toBe("visible");
    expect(card.contains(label)).toBe(true);
    expect(label.closest('[aria-hidden="true"]')).toBeNull();
    expect(view.getByText("J").closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it.each([
    ["hearts", 0],
    ["diamonds", 1],
    ["clubs", 2],
    ["spades", 3],
  ])("uses the same centered %s icon for number and face cards", (_name, suit) => {
    const numberCard = render(<GameCard card={{ rank: 7, suit }} />);
    const faceCard = render(<GameCard card={{ rank: 12, suit }} />);

    const numberIcon = numberCard.container.querySelector("svg");
    const faceIcon = faceCard.container.querySelector("svg");

    expect(numberIcon).not.toBeNull();
    expect(faceIcon?.innerHTML).toBe(numberIcon?.innerHTML);
    expect(faceCard.container.querySelectorAll("svg")).toHaveLength(1);
  });

  it("keeps a single named joker with decorative artwork", () => {
    const view = render(<GameCard card={{ isJoker: true }} />);

    const joker = view.getByLabelText("Joker");
    expect(joker.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    expect(joker.querySelectorAll('.pearl-paper[aria-hidden="true"] .pearl-joker')).toHaveLength(1);
  });

  it.each([{ isJoker: true }, { rank: 7, suit: 3 }])(
    "hides face details on the back of %o",
    (card) => {
      const view = render(<GameCard card={card} faceDown />);

      expect(view.getByLabelText("Face-down card").querySelector("svg")).toBeNull();
      expect(
        view.container.querySelector(
          ".pearl-joker, [data-card-joker], [data-card-rank], [data-card-suit]",
        ),
      ).toBeNull();
    },
  );

  it("shows the face-up discard with reduced motion except while dragging it", async () => {
    reducedMotion.set("true");
    const drag = createDragStore();
    const view = render(
      <BoardDrag value={drag}>
        <DrawCard card={{ rank: 7, suit: 3 }} source="discard" disabled={false} />
      </BoardDrag>,
    );
    const card = view.getByRole("button", { name: "7 of Spades" });
    expect(card.querySelector("svg")).not.toBeNull();
    expect(card.textContent).toContain("7");

    await applyUtilityStyles(card);
    expect(getComputedStyle(card).opacity).toBe("1");
    act(() => drag.setState(() => ({ id: DRAW_DRAG_IDS.discard, over: null })));
    await applyUtilityStyles(card);
    expect(getComputedStyle(card).opacity).toBe("0");
    act(() => drag.setState(() => null));
    expect(getComputedStyle(card).opacity).toBe("1");
  });
});
