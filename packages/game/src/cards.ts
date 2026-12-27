import type { CardSnapshot, CompositionSnapshot } from "@compositions/protocol";

export type Card = CardSnapshot;
export type Composition = CompositionSnapshot;
export type Variant = Composition["type"];

const suits = [0, 1, 2, 3];
const naturals = suits.flatMap((suit) =>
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

function validCard(card: Partial<Card>): card is Card {
  return (
    card.isJoker ||
    (card.rank !== undefined &&
      Number.isInteger(card.rank) &&
      card.rank >= 1 &&
      card.rank <= 13 &&
      card.suit !== undefined &&
      Number.isInteger(card.suit) &&
      card.suit >= 0 &&
      card.suit < 4)
  );
}

function setShape(cards: Card[]) {
  if (cards.length > 4) return null;
  let rank: number | undefined;
  let mask = 0;
  let wild = false;
  for (const card of cards) {
    if (card.isJoker) {
      wild = true;
      continue;
    }
    rank ??= card.rank;
    const bit = 1 << card.suit;
    if (rank !== card.rank || mask & bit) return null;
    mask |= bit;
  }
  return { rank, mask, wild, points: cards.length * rankPointValue(rank ?? 1) };
}

function asSet(cards: Card[]): Composition | null {
  const shape = setShape(cards);
  if (!shape) return null;
  const { rank, mask, wild, points } = shape;
  const set: Composition = {
    type: "set",
    cards,
    points,
    complete: !wild && cards.length === 4,
  };
  if (wild) {
    const missing =
      rank === undefined
        ? naturals
        : suits.filter((suit) => !(mask & (1 << suit))).map((suit) => ({ rank, suit }));
    set.jokerRepresentations = {};
    for (const [i, card] of cards.entries())
      if (card.isJoker) set.jokerRepresentations[i] = missing;
  }
  return set;
}

// Prefix sums let the search score a possible run without constructing
// cards or joker representations. The 14th position is a high ace.
const runTotals = new Uint8Array(15);
for (let position = 1; position <= 14; position++)
  runTotals[position] =
    runTotals[position - 1]! + rankPointValue(position === 14 ? 1 : position, position === 1);

// Ranks 1 and 14 represent the two possible positions of an ace. Try high first,
// then low. The order submitted by the player disambiguates boundary jokers.
function runPoints(cards: Card[], candidates?: Composition[]) {
  const length = cards.length;
  let suit: number | undefined;
  let aces = 0;
  let mask = 0;
  let wild = 0;
  for (const card of cards) {
    if (card.isJoker) {
      wild++;
      continue;
    }
    suit ??= card.suit;
    if (suit !== card.suit) return null;
    const rank = card.rank;
    if (rank === 1) {
      if (++aces > 2) return null;
      continue;
    }
    if (mask & (1 << rank)) return null;
    mask |= 1 << rank;
  }

  let maxPoints = 0;
  for (const aceMask of aces === 0
    ? [0]
    : aces === 1
      ? [1 << 14, 1 << 1]
      : [(1 << 14) | (1 << 1)]) {
    const ranks = mask | aceMask;
    const window = (1 << length) - 1;
    const lastStart = wild === length ? 1 : 15 - length;
    for (let start = 1; start <= lastStart; start++) {
      if ((ranks & (window << start)) !== ranks) continue;
      // An explicitly typed all-joker run starts A,2,3,... with the ace worth ten.
      const points =
        runTotals[start + length - 1]! - runTotals[start - 1]! + (wild === length ? 9 : 0);
      maxPoints = Math.max(maxPoints, points);
      if (!candidates) continue;
      const ordered: Card[] = [];
      const replacements: Record<number, Card[]> = {};
      for (let i = 0; i < length; i++) {
        const position = start + i;
        const rank = position === 14 ? 1 : position;
        const card = { rank, suit: suit ?? 0 };
        if (ranks & (1 << position)) {
          ordered.push(card);
        } else {
          ordered.push(joker);
          replacements[i] = [card];
        }
      }
      candidates.push({
        type: "run",
        cards: ordered,
        points,
        complete: length === 14 && !wild,
        ...(wild ? { jokerRepresentations: replacements } : {}),
      });
    }
  }
  return maxPoints || null;
}

// Match duplicate aces and jokers in their submitted order. Keep the actual
// cards so an extension can distinguish new placements from old table cards.
function orderedCards(input: Card[], order: Card[]) {
  const remaining = input.slice();
  return order.map((card) => {
    const index = remaining.findIndex((other) => cardsEqual(card, other));
    return remaining.splice(index, 1)[0]!;
  });
}

// Unchanged table cards keep their object identity, even after sorting.
// Only newly inserted cards and replacements count toward the opening.
export function placedPoints(group: Composition, previous: Card[]) {
  let total = 0;
  for (const [i, card] of group.cards.entries()) {
    if (previous.includes(card)) continue;
    if (group.type === "set") total += group.points / group.cards.length;
    else {
      const rank = card.rank ?? group.jokerRepresentations?.[i]?.[0]?.rank;
      if (rank === undefined) return null;
      total += rankPointValue(rank, i === 0);
    }
  }
  return total;
}

// Search may choose the best legal order. A submitted play must instead
// use the player's actual order. Only score the cards being placed.
export function groupPoints(cards: Card[], target?: Composition) {
  if (target?.type !== "run") {
    const set = setShape(cards);
    if (set) return (cards.length - (target?.cards.length ?? 0)) * rankPointValue(set.rank ?? 1);
    if (target) return null;
  }
  if (!target) return runPoints(cards);
  // Ordinary ranks have a fixed value even if an old joker shifts.
  const fixed = (card: Card): card is Extract<Card, { rank: number }> =>
    !card.isJoker && card.rank !== 1;
  if (target.cards.every(fixed)) {
    const points = runPoints(cards);
    return points === null ? null : points - target.points;
  }
  const extra = cards.slice(target.cards.length);
  if (extra.every(fixed))
    return runPoints(cards)
      ? extra.reduce((sum, card) => sum + rankPointValue(card.rank), 0)
      : null;

  return bestExtension(cards, target.cards);
}

// The web always appends one batch before prepending the other. Try the
// highest scoring order first. Stop as soon as the best possible score is
// reached or any original-hand composition (at least six points) will open.
function bestExtension(cards: Card[], previous: Card[]) {
  const variants: Composition[] = [];
  if (!runPoints(cards, variants)) return null;
  let order: Card[] = [];
  let limit = 0;
  for (const variant of variants) {
    variant.cards = orderedCards(cards, variant.cards);
    const points = placedPoints(variant, previous)!;
    if (points > limit) {
      limit = points;
      order = variant.cards.filter((card) => !previous.includes(card));
    }
  }
  let best = 0;
  function search(start: number): boolean {
    if (start < order.length) {
      for (let i = start; i < order.length; i++) {
        if (i !== start && cardsEqual(order[start]!, order[i]!)) continue;
        [order[start], order[i]] = [order[i]!, order[start]!];
        if (search(start + 1)) return true;
        [order[start], order[i]] = [order[i]!, order[start]!];
      }
      return false;
    }
    for (let split = 0; split <= order.length; split++) {
      const right =
        split < order.length ? asRun([...previous, ...order.slice(split)], false) : undefined;
      if (right === null) continue;
      const result = split
        ? asRun([...order.slice(0, split), ...(right?.cards ?? previous)], false)
        : right;
      best = Math.max(best, placedPoints(result!, previous) ?? 0);
      if (best === limit || best >= minimumOpeningPoints - 6) return true;
    }
    return false;
  }
  search(0);
  return best || null;
}

function asRun(cards: Card[], requireOrder: boolean): Composition | null {
  const candidates: Composition[] = [];
  const maxPoints = runPoints(cards, candidates);
  if (maxPoints === null) return null;

  // Match the existing normalization of sortable runs. Never invent a joker
  // identity when two different arrangements match equally well.
  function best(input: Card[]) {
    let chosen: Composition | undefined;
    let matches = -1;
    for (const candidate of candidates) {
      let count = 0;
      for (let i = 0; i < input.length; i++)
        if (cardsEqual(input[i]!, candidate.cards[i]!)) count++;
      if (count === input.length) return candidate;
      if (count === matches) return undefined;
      if (count > matches) {
        chosen = candidate;
        matches = count;
      }
    }
    return chosen;
  }
  // A submitted run in either direction takes priority over a partial match.
  const reverse = cards.toReversed();
  for (const input of [cards, reverse]) {
    const exact = candidates.find((candidate) =>
      input.every((card, i) => cardsEqual(card, candidate.cards[i]!)),
    );
    if (exact) {
      exact.cards = input;
      return exact;
    }
  }
  const result = best(cards) ?? best(reverse);
  if (!result)
    return requireOrder ? null : { type: "run", cards, points: maxPoints, complete: false };
  if (result.jokerRepresentations && !best(result.cards)) {
    if (requireOrder) return null;
    delete result.jokerRepresentations;
  }
  result.cards = orderedCards(cards, result.cards);
  return result;
}

export function compose(cards: Card[], type?: Variant, requireOrder = false): Composition | null {
  if (cards.length < 3 || cards.length > 14 || !cards.every(validCard)) return null;
  if (type !== "run") {
    const set = asSet(cards);
    if (set || type === "set") return set;
  }
  return asRun(cards, requireOrder);
}

export function isValidDraftComposition(cards: Card[], type?: Variant) {
  return compose(cards, type) !== null;
}

export function isCompleteDraftComposition(cards: Card[], type?: Variant) {
  return compose(cards, type)?.complete ?? false;
}

export function draftCompositionPointTotal(
  cards: Partial<Card>[],
  type?: Variant,
  previous?: Card[],
) {
  if (!cards.every(validCard) || cards.every((card) => card.isJoker)) return null;
  const result = compose(cards, type);
  if (result) return previous ? placedPoints(result, previous) : result.points;
  if (cards.some((card) => card.isJoker)) return null;
  return cards.reduce(
    (sum, card) => (previous?.includes(card) ? sum : sum + rankPointValue(card.rank ?? 0)),
    0,
  );
}

export function canReclaimJokerWithCard(composition: Composition, index: number, card: Card) {
  const options = composition.jokerRepresentations?.[index];
  return (
    !!composition.cards[index]?.isJoker && options?.length === 1 && cardsEqual(options[0]!, card)
  );
}
