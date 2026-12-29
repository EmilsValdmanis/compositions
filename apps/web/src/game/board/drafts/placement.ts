import { compose, canReclaimJokerWithCard } from "@compositions/game";
import type { CompositionSnapshot } from "@compositions/protocol";
import { placeDraftCard } from "../drag/drop";
import { type DraftComposition, removeHandKeyFromDrafts } from "./edit";
import type { HandEntry } from "#/game/cards/card";
import { cardsWithTableDraft, planTableDraft, type TableDraftPlan } from "./table-draft";

export type Placement = {
  // Entries on each edge are applied nearest the existing cards first.
  start: HandEntry[];
  end: HandEntry[];
  reclaim?: { jokerIndex: number; entry: HandEntry };
  reorder?: HandEntry[];
};

export function previewGroup(group: CompositionSnapshot, draft?: TableDraftPlan) {
  return draft ? compose(cardsWithTableDraft(group, draft), group.type) : group;
}

export function placements(
  original: CompositionSnapshot,
  draft: TableDraftPlan | undefined,
  selected: HandEntry[],
): Placement[] {
  if (!selected.length) return [];
  const group = previewGroup(original, draft);
  const single = selected.length === 1 ? selected[0] : undefined;
  if (single) {
    // Only jokers that were on the table at turn start can be reclaimed.
    // Adding the third natural suit can resolve a previously ambiguous set.
    const set = group?.type === "set" ? group : undefined;
    const offset = set
      ? (draft?.additions.find((a) => a.insertIndex === 0)?.entries.length ?? 0)
      : 0;
    const index = original.cards.findIndex(
      (card, i) =>
        card.isJoker &&
        !draft?.reclaims.some((r) => r.jokerIndex === i) &&
        canReclaimJokerWithCard(set ?? original, i + offset, single.card),
    );
    if (index >= 0) return [{ start: [], end: [], reclaim: { jokerIndex: index, entry: single } }];
  }
  if (!group) {
    // A player can drag a distant rank first, then tap the missing cards.
    // Rebuild both edges together, preserving any earlier joker swaps.
    if (original.type !== "run" || !draft?.additions.length) return [];
    const reorder = draft.additions.flatMap(({ entries }) => entries);
    const base = { ...draft, additions: [] };
    return placements(original, base, [...reorder, ...selected]).map((option) => ({
      ...option,
      reorder,
    }));
  }
  if (group.type === "set") {
    // An addition fills the last slot. Only original jokers can be swapped above.
    if (draft?.additions.length) return [];
    const cards = cardsWithTableDraft(group, planTableDraft(group, { entries: selected }));
    return compose(cards, "set") ? [{ start: [], end: selected }] : [];
  }

  // Anchor the existing run on a known rank. This fixes both ace positions
  // and keeps an edge joker from silently changing rank when extending a run.
  const ranks = group.cards.map((card, i) =>
    card.isJoker ? group.jokerRepresentations?.[i]?.[0] : card,
  );
  const anchor = ranks.findIndex((card) => card?.rank && card.rank !== 1);
  const natural = ranks[anchor];
  if (!natural?.rank) return [];
  const { suit } = natural;
  const first = natural.rank - anchor;
  const last = first + group.cards.length - 1;
  const options: Placement[] = [];
  for (let high = selected.length; high >= 0; high--) {
    const low = selected.length - high;
    if (first - low < 1 || last + high > 14) continue;
    const pool = selected.slice();
    function take(position: number) {
      const rank = position === 14 ? 1 : position;
      const match = pool.findIndex(({ card }) => card.rank === rank && card.suit === suit);
      const index = match >= 0 ? match : pool.findIndex(({ card }) => card.isJoker);
      return index < 0 ? [] : pool.splice(index, 1);
    }
    const start = Array.from({ length: high }, (_, i) => last + i + 1).flatMap(take);
    const end = Array.from({ length: low }, (_, i) => first - i - 1).flatMap(take);
    if (!pool.length) options.push({ start, end });
  }
  return options;
}

export function applyPlacement(
  drafts: DraftComposition[],
  table: CompositionSnapshot[],
  compositionIndex: number,
  placement: Placement,
  id: string,
) {
  if (placement.reclaim) {
    const target = { compositionIndex, jokerIndex: placement.reclaim.jokerIndex };
    return placeDraftCard(
      drafts,
      placement.reclaim.entry.key,
      { type: "table", target },
      table,
      id,
    );
  }
  let next = drafts;
  for (const entry of placement.reorder ?? []) next = removeHandKeyFromDrafts(next, entry.key);
  for (const edge of ["start", "end"] as const) {
    const target = { type: "table", target: { compositionIndex, edge } } as const;
    for (const entry of placement[edge]) {
      next = placeDraftCard(next, entry.key, target, table, id);
    }
  }
  return next;
}
