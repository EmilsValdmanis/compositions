import { describe, expect, it } from "bun:test";
import {
  draftCompositionPointTotal,
  isCompleteDraftComposition,
  isValidDraftComposition,
} from "./compositions";
import { joker, newDeck, type Card } from "./cards";

const c = (rank: number, suit = 0): Card => ({ rank, suit });

describe("draft previews", () => {
  const full = newDeck().slice(0, 13);
  it.each([
    ["a joker in a set", [c(10), c(10, 1), joker], 30],
    ["a joker representing a king", [c(12), joker, c(1)], 30],
    ["a joker filling a gap", [c(6), joker, c(8)], 21],
    ["an ace-low run with a joker", [c(1), joker, c(3)], 6],
    ["an ace at each end", [...full, c(1)], 95],
    ["a high ace represented by a joker", [...full, joker], 95],
    ["a single natural card", [c(5)], 5],
    ["two natural cards", [c(6), c(7)], 13],
    ["a gapped run", [c(5), c(7), c(8)], 20],
    ["a mixed-suit run", [c(5), c(6, 1), c(7)], 18],
    ["a duplicate-suit set", [c(9), c(9), c(9, 1)], 27],
    ["an empty draft", [], null],
    ["an unresolved joker", [c(6), joker], null],
    ["a missing rank", [{ suit: 0 }, c(2), c(3)], null],
    ["a missing suit", [{ rank: 1 }, c(2), c(3)], null],
    ["a card outside the deck", [c(14), c(2), c(3)], null],
  ] as const)("scores %s", (_label, cards, points) => {
    expect(draftCompositionPointTotal([...cards])).toBe(points);
  });

  it("prefers sets unless extending an existing run", () => {
    const cards = [c(6), joker, joker];
    expect(draftCompositionPointTotal(cards)).toBe(18);
    expect(draftCompositionPointTotal(cards, "set")).toBe(18);
    expect(draftCompositionPointTotal(cards, "run")).toBe(21);
  });

  it("distinguishes a valid draft from a known total or a complete set", () => {
    const wilds = [joker, joker, joker];
    expect(isValidDraftComposition([c(5), c(7), c(8)])).toBe(false);
    expect(isValidDraftComposition(wilds)).toBe(true);
    expect(draftCompositionPointTotal(wilds)).toBeNull();
    const nines = [c(9), c(9, 1), c(9, 2)];
    expect(isCompleteDraftComposition([...nines, c(9, 3)])).toBe(true);
    expect(isCompleteDraftComposition([...nines, joker], "set")).toBe(false);
  });
});
