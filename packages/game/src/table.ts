import {
  ClientError,
  type JokerReclaimRequest,
  type TablePlayRequest,
} from "@compositions/protocol";
import { canReclaimJokerWithCard, compose, placedPoints } from "./compositions";
import { cardsEqual, joker, minimumOpeningPoints, type Card, type Composition } from "./cards";

export function reclaim(target: Composition, index: number, card: Card) {
  if (!canReclaimJokerWithCard(target, index, card)) return null;
  return compose(target.cards.with(index, { ...card }), target.type);
}

function removeCards(hand: Card[], cards: Card[]) {
  const remaining = hand.slice();
  for (const card of cards) {
    const i = remaining.findIndex((other) => cardsEqual(card, other));
    if (i < 0) return null;
    remaining.splice(i, 1);
  }
  return remaining;
}

function invalid(): never {
  throw new ClientError("invalid_composition");
}

// Plan an entire table change before touching the hand. A set joker that has two
// possible suits can become unambiguous after an addition in this same request.
export function planPlay(
  hand: Card[],
  table: Composition[],
  opened: boolean,
  { compositions, additions, reclaims }: TablePlayRequest,
  required?: Card,
) {
  if (!compositions.length && !additions.length && !reclaims.length) invalid();
  const created = compositions.map(({ cards }) => compose(cards, undefined, true) ?? invalid());
  const played = created.flatMap((group) => group.cards);
  const updated = table.slice();
  let points = created.reduce((sum, group) => sum + group.points, 0);
  const deferred: JokerReclaimRequest[] = [];
  function replace(
    { compositionIndex: i, jokerIndex: index, replacementCard: replacement }: JokerReclaimRequest,
    canDefer: boolean,
  ) {
    const target = updated[i] ?? invalid();
    const next = reclaim(target, index, replacement);
    if (!next) {
      if (
        canDefer &&
        target.type === "set" &&
        target.jokerRepresentations?.[index]?.some((option) => cardsEqual(option, replacement))
      ) {
        deferred.push({ compositionIndex: i, jokerIndex: index, replacementCard: replacement });
        return;
      }
      invalid();
    }
    played.push(replacement);
    updated[i] = next;
  }
  for (const request of reclaims) replace(request, true);
  for (const { compositionIndex: i, insertIndex, cards } of additions) {
    const target = updated[i] ?? invalid();
    const at = insertIndex ?? target.cards.length;
    if (!cards.length || at < 0 || at > target.cards.length) invalid();
    for (const pending of deferred) {
      if (pending.compositionIndex === i && at <= pending.jokerIndex)
        pending.jokerIndex += cards.length;
    }
    const inserted = cards.map((card) => ({ ...card }));
    const combined = target.cards.toSpliced(at, 0, ...inserted);
    updated[i] = compose(combined, target.type) ?? invalid();
    played.push(...cards);
  }
  for (const pending of deferred) replace(pending, false);
  if (!opened) {
    if (!created.some((group) => removeCards(hand, group.cards)))
      throw new ClientError("initial_own_composition");
    for (const [i, group] of updated.entries()) {
      if (group !== table[i]) points += placedPoints(group, table[i]!.cards) ?? invalid();
    }
    if (points < minimumOpeningPoints) throw new ClientError("initial_points");
  }
  const remaining = removeCards([...hand, ...reclaims.map(() => joker)], played);
  if (!remaining) throw new ClientError("cards_not_in_hand");
  if (!remaining.length) throw new ClientError("keep_final_discard");
  if (required && !played.some((card) => cardsEqual(card, required)))
    throw new ClientError("use_drawn_discard");
  return { hand: remaining, table: [...updated, ...created], created, played };
}
