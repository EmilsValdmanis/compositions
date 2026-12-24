// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "bun:test";

import { DrawCard } from "./game-card-input";
import { GameCard } from "#/components/game/game-card";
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

  it("contains face layers within the card's stacking context", () => {
    const view = render(<GameCard card={{ rank: 13, suit: 0 }} />);

    expect(view.container.querySelector("[data-game-card]")?.classList.contains("isolate")).toBe(
      true,
    );
  });

  it("does not clip activity labels positioned outside the card face", () => {
    const view = render(
      <GameCard
        card={{ rank: 11, suit: 1 }}
        decoration={{ highlight: "addition", label: <span>Add</span> }}
      />,
    );

    const card = view.container.querySelector("[data-game-card]");

    expect(view.getByText("Add")).toBeTruthy();
    expect(card?.classList.contains("overflow-hidden")).toBe(false);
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
    expect(joker.querySelector('image[href="/tide/joker.svg"]')).toBeTruthy();
  });

  it.each([{ isJoker: true }, { rank: 7, suit: 3 }])(
    "hides face details on the back of %o",
    (card) => {
      const view = render(<GameCard card={card} faceDown />);

      expect(view.getByLabelText("Face-down card").querySelector("svg")).toBeNull();
      expect(
        view.container.querySelector("[data-card-joker], [data-card-rank], [data-card-suit]"),
      ).toBeNull();
    },
  );

  it("keeps interactive cards visible when reduced motion is enabled", () => {
    reducedMotion.set("true");

    const view = render(<DrawCard card={{ rank: 7, suit: 3 }} source="discard" disabled={false} />);

    const card = view.container.querySelector("button");
    expect(card?.classList.contains("opacity-0")).toBe(false);
    expect(card?.getAttribute("aria-label")).toBeTruthy();
    expect(card?.querySelector("svg")).toBeTruthy();
  });
});
