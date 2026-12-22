import {
  cardsEqual,
  compose,
  groupPoints,
  joker,
  jokerReclaimPointValue,
  minimumOpeningPoints,
  type Card,
  type Composition,
} from "./cards";
import { reclaim } from "./table";

type Visit = (mask: number, points: number) => boolean;

// Slot masks distinguish physical copies from the two decks. Only cards of
// the same rank or suit can join a particular group.
function candidates(cards: Card[], available: number) {
  let wild = 0;
  const ranks = new Int32Array(14);
  const suits = new Int32Array(4);
  for (const [i, card] of cards.entries()) {
    const bit = 1 << i;
    if (!(available & bit)) continue;
    if (card.isJoker) wild |= bit;
    else {
      ranks[card.rank] = ranks[card.rank]! | bit;
      suits[card.suit] = suits[card.suit]! | bit;
    }
  }

  return function visit(target: Composition | undefined, required: number, accept: Visit) {
    const group = target ? target.cards.slice() : [];
    const size = group.length;
    const max = target?.type === "set" ? 4 : 14;
    if (size >= max) return false;

    function collect(pool: number) {
      if ((pool & required) !== required) return false;
      const free = pool ^ required;
      // Try larger groups first, which often open immediately.
      for (let subset = free; ; subset = (subset - 1) & free) {
        const mask = subset | required;
        if (mask && mask !== available) {
          group.length = size;
          for (let bits = mask; bits && group.length <= max; bits &= bits - 1)
            group.push(cards[31 - Math.clz32(bits & -bits)]!);
          if (group.length >= 3 && group.length <= max) {
            const next = groupPoints(group, target?.type);
            if (next !== null && accept(mask, next - (target?.points ?? 0))) return true;
          }
        }
        if (!subset) return false;
      }
    }

    if (target) {
      const natural = target.cards.find((card) => !card.isJoker);
      if (natural)
        return collect(
          (target.type === "set" ? ranks[natural.rank]! : suits[natural.suit]!) | wild,
        );
      // A set of three jokers can only accept one more card.
      if (target.type === "set") {
        for (let bits = available; bits; bits &= bits - 1) if (collect(bits & -bits)) return true;
        return false;
      }
    }
    const pools = new Set<number>([wild]);
    if (!target) for (const mask of ranks) if (mask) pools.add(mask | wild);
    for (const mask of suits) if (mask) pools.add(mask | wild);
    for (const pool of pools) if (collect(pool)) return true;
    return false;
  };
}

function canPlay(
  cards: Card[],
  table: Composition[],
  opened: boolean,
  required: number,
  synthetic: number,
  spent: number,
  points: number,
) {
  const available = ((1 << cards.length) - 1) & ~spent;
  const visit = candidates(cards, available);
  if (opened) {
    const any = () => true;
    return (
      !required ||
      table.some((group) => visit(group, required, any)) ||
      visit(undefined, required, any)
    );
  }

  // Seed the search with exactly one group made from the original hand.
  // Reclaims can never create one if none is possible now.
  const groups = new Map<number, number>();
  const enough = (mask: number, total: number) =>
    (mask & required) === required && total >= minimumOpeningPoints;
  let hasOwn = false;
  let hasPickup = !required;
  if (
    visit(undefined, 0, (mask, score) => {
      groups.set(mask, score);
      if (mask & required) hasPickup = true;
      if (mask & synthetic) return false;
      hasOwn = true;
      return enough(mask, points + score);
    })
  )
    return true;
  if (!hasOwn) return "no_opening";
  if (!hasPickup && !table.some((group) => visit(group, required, () => true))) return false;
  if (groups.size === 1 && !table.length) return false;

  // Once an own group exists, only the best score per used subset matters.
  // At most 2^13 subsets are reachable. Total points fit in Int16, even
  // when a change to the value of a table joker subtracts points.
  const unseen = -32768;
  const best = new Int16Array(1 << cards.length).fill(unseen);
  const reachable: number[] = [];
  for (const [mask, score] of groups) {
    if (mask & synthetic) continue;
    best[mask] = points + score;
    reachable.push(mask);
  }

  function combine(scores: Int16Array, count: number, mask: number, score: number) {
    for (let i = 0; i < count; i++) {
      const used = reachable[i]!;
      if (used & mask || (used | mask) === available) continue;
      const next = used | mask;
      const total = scores[used]! + score;
      if (enough(next, total)) return true;
      if (best[next] === unseen) reachable.push(next);
      if (total > best[next]!) best[next] = total;
    }
    return false;
  }
  for (const [mask, score] of groups) if (combine(best, reachable.length, mask, score)) return true;
  for (const target of table) {
    // All additions to one table group must form a single legal update.
    // Read the scores from before that group, so it cannot be used twice.
    const count = reachable.length;
    let before: Int16Array | undefined;
    if (
      visit(target, 0, (mask, score) => {
        if (score <= 0 && !(mask & required)) return false;
        before ??= best.slice();
        return combine(before, count, mask, score);
      })
    )
      return true;
  }
  return false;
}

export function canTakeDiscard(
  hand: Card[],
  discard: Card | undefined,
  table: Composition[],
  opened: boolean,
): boolean {
  if (!discard) return false;
  const cards = [...hand, discard];
  const required = 1 << hand.length;
  // A swap replaces exactly one hand slot. Track its origin so it cannot
  // become the only opening composition made from cards already in hand.
  function search(
    active: Composition[],
    synthetic: number,
    spent: number,
    points: number,
    from: number,
  ): boolean {
    const result = canPlay(
      cards,
      active,
      opened,
      required & ~(synthetic | spent),
      synthetic,
      spent,
      points,
    );
    if (result === "no_opening") return false;
    if (result) return true;
    const find = (value: Card) =>
      cards.findLastIndex((card, i) => !(spent & (1 << i)) && cardsEqual(card, value));
    for (let i = from; i < active.length; i++) {
      const target = active[i]!;
      if (!target.jokerRepresentations) continue;
      for (const [key, options] of Object.entries(target.jokerRepresentations)) {
        const [replacement, addition] = options;
        if (!replacement || options.length > 2) continue;
        const slot = find(replacement);
        if (slot < 0) continue;
        // A three-card set can become exact by adding one missing suit,
        // then replacing the joker with the other, in the same submission.
        let group = target;
        let used = spent;
        if (addition) {
          const extra = find(addition);
          if (extra < 0 || target.type !== "set" || target.cards.length !== 3) continue;
          group = compose([...target.cards, addition], "set")!;
          used |= 1 << extra;
        }
        const index = Number(key);
        const next = reclaim(group, index, replacement);
        if (!next) continue;
        const gained =
          group.points - target.points + jokerReclaimPointValue(group, index, replacement)!;
        cards[slot] = joker;
        if (search(active.with(i, next), synthetic | (1 << slot), used, points + gained, i))
          return true;
        cards[slot] = replacement;
      }
    }
    return false;
  }
  return search(table, 0, 0, 0, 0);
}
