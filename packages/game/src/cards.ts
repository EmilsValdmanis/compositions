import type { CardSnapshot, CompositionSnapshot } from "@compositions/protocol";

export type Card = CardSnapshot;
export type Composition = CompositionSnapshot;
export type Variant = Composition["type"];

export const suits = [0, 1, 2, 3];
export const naturals = suits.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })),
);
export const joker = { isJoker: true } as const;
export const handSize = 12;
export const minimumOpeningPoints = 40;

export function shuffle(cards: Card[], random = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
}

export function newDeck() {
  const deck = [...naturals, joker, joker];
  return [...deck, ...deck];
}

export function cardsEqual(a: Card, b: Card) {
  return a.isJoker ? !!b.isJoker : !b.isJoker && a.rank === b.rank && a.suit === b.suit;
}

// Display order distinguishes duplicate cards without changing their dealt indices.
export function keyedCards(cards: Card[]) {
  const occurrences = new Map<string, number>();

  return cards.map((card, index) => {
    const identity = card.isJoker ? "joker" : `${card.rank ?? "?"}-${card.suit ?? "?"}`;
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    return { card, index, key: `${identity}-${occurrence}` };
  });
}

export function applyHandEntryOrder<T extends { key: string }>(
  entries: T[],
  orderedKeys: string[],
) {
  if (orderedKeys.length === 0) {
    return entries;
  }

  const remaining = new Map(entries.map((entry) => [entry.key, entry]));
  const ordered: T[] = [];
  for (const key of orderedKeys) {
    const entry = remaining.get(key);
    if (entry) {
      ordered.push(entry);
      remaining.delete(key);
    }
  }
  ordered.push(...remaining.values());
  return ordered;
}

export function rankPointValue(rank: number, aceLow = false) {
  if (rank === 1) return aceLow ? 1 : 10;
  return rank >= 2 && rank <= 13 ? Math.min(rank, 10) : 0;
}

export function handPoints(hand: Card[]) {
  return hand.reduce(
    (total, card) => total + (card.isJoker ? 20 : rankPointValue(card.rank, hand.length === 1)),
    0,
  );
}

export function specialWin(hand: Card[]) {
  if (hand.length !== handSize) return null;
  let suit: number | undefined;
  let sameSuit = true;
  const odd = new Set<number>();
  let wild = 0;
  for (const card of hand) {
    if (card.isJoker) {
      wild++;
      continue;
    }
    suit ??= card.suit;
    if (suit !== card.suit) sameSuit = false;
    const id = card.suit * 13 + card.rank;
    if (!odd.delete(id)) odd.add(id);
  }
  if (sameSuit) return "sameSuitWins";
  return odd.size <= wild ? "sixPairsWins" : null;
}
