import {
  cardsEqual,
  compose,
  joker,
  jokerReclaimPointValue,
  minimumOpeningPoints,
  type Card,
  type Composition,
} from "./cards";
import { reclaim } from "./table";

type Candidate = { mask: number; points: number; target: number; own: boolean };

// A hand has at most 13 slots after drawing. Generate only subsets that share a
// rank or a suit. Slot masks keep duplicate cards from the two decks distinct.
function visitCandidates(
  cards: Card[],
  table: Composition[],
  required: number,
  synthetic: number,
  spent: number,
  visit: (move: Candidate) => boolean,
) {
  const available = ((1 << cards.length) - 1) & ~spent;
  let wild = 0;
  const rankMasks = new Int32Array(14);
  const suitMasks = new Int32Array(4);
  for (const [i, card] of cards.entries()) {
    if (spent & (1 << i)) continue;
    if (card.isJoker) wild |= 1 << i;
    else {
      rankMasks[card.rank] = rankMasks[card.rank]! | (1 << i);
      suitMasks[card.suit] = suitMasks[card.suit]! | (1 << i);
    }
  }

  function collect(pool: number, target?: Composition, index = -1) {
    if ((required & pool) !== required) return false;
    const free = pool ^ required;
    let subset = 0;
    do {
      const mask = subset | required;
      subset = (subset - free) & free;
      if (!mask || mask === available) continue;
      if (!target) {
        const twoOrMore = mask & (mask - 1);
        if (!(twoOrMore & (twoOrMore - 1))) continue;
      }
      const group: Card[] = target ? target.cards.slice() : [];
      for (let bits = mask; bits; bits &= bits - 1)
        group.push(cards[31 - Math.clz32(bits & -bits)]!);
      const next = compose(group, target?.type);
      if (!next) continue;
      if (
        visit({
          mask,
          points: next.points - (target?.points ?? 0),
          target: index,
          own: !target && !(mask & synthetic),
        })
      )
        return true;
    } while (subset);
    return false;
  }
  for (const [i, target] of table.entries()) {
    const natural = target.cards.find((card) => !card.isJoker);
    const pool = !natural
      ? available
      : (target.type === "set" ? rankMasks[natural.rank]! : suitMasks[natural.suit]!) | wild;
    if (collect(pool, target, i)) return true;
  }
  const pools = new Set<number>([wild]);
  for (const mask of rankMasks) if (mask) pools.add(mask | wild);
  for (const mask of suitMasks) if (mask) pools.add(mask | wild);
  for (const pool of pools) if (collect(pool)) return true;
  return false;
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
  if (opened && !required) return true;
  const all = (1 << cards.length) - 1;
  // Most allowed pickups can be decided by a single group. Only keep
  // candidates for the multi-group search when one group is not enough.
  const first: Candidate[] = [];
  if (
    visitCandidates(cards, table, required, synthetic, spent, (play) => {
      if (opened || (play.own && points + play.points >= minimumOpeningPoints)) return true;
      first.push(play);
      return false;
    })
  )
    return true;
  if (opened || !first.length) return false;
  const usedTargets = new Set<number>();
  // Other groups cannot spend the picked-up card a second time.
  const support = required ? [] : first;
  if (required)
    visitCandidates(cards, table, 0, synthetic, spent | required, (play) => {
      support.push(play);
      return false;
    });
  // All additions to the same composition can be combined in a single move.
  // Reserve one slot for the final discard even if that card is a reclaimed joker.
  function accepts(
    play: Candidate,
    used: number,
    total: number,
    own: boolean,
    from: number,
  ): boolean {
    if (used & play.mask || (used | play.mask) === all) return false;
    if (usedTargets.has(play.target)) return false;
    const next = total + play.points;
    const hasOwn = own || play.own;
    if (hasOwn && next >= minimumOpeningPoints) return true;
    if (play.target >= 0) usedTargets.add(play.target);
    for (let i = from; i < support.length; i++) {
      if (accepts(support[i]!, used | play.mask, next, hasOwn, i + 1)) return true;
    }
    usedTargets.delete(play.target);
    return false;
  }
  return first.some((play, i) => accepts(play, spent, points, false, required ? 0 : i + 1));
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
    if (canPlay(cards, active, opened, required & ~(synthetic | spent), synthetic, spent, points))
      return true;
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
