import type { DraftCompositionSnapshot, TurnActivitySnapshot } from "@compositions/protocol";
import { compose, draftCompositionPointTotal } from "@compositions/game";
import { buildHandEntries, type HandEntry } from "#/game/cards/card";
import type { DraftedCompositionView, TableCompositionView } from "#/game/board/drafts/views";
import { cardsWithTableDraft, draftPreviewForComposition } from "#/game/board/drafts/table-draft";

export type VisibleTableComposition = TableCompositionView & {
  interactive: boolean;
  draftPlayerId?: string;
};

function draftPreview(entries: HandEntry[], manualOrder = false) {
  const cards = entries.map((entry) => entry.card);
  const group = compose(cards, undefined, true);
  let displayEntries = entries;
  const sortedRun = !manualOrder && group?.type === "run";
  if (sortedRun) {
    // Match each occurrence once, keeping the original drag keys and submitted order.
    const remaining = entries.slice();
    displayEntries = group.cards
      .map((card) => {
        const index = remaining.findIndex((entry) => entry.card === card);
        return remaining.splice(index, 1)[0]!;
      })
      .reverse();
  }
  return {
    displayEntries,
    sortedRun,
    pointTotal: draftCompositionPointTotal(cards),
    complete: group?.complete ?? false,
  };
}

export type ScoredDraft<T> = T & ReturnType<typeof draftPreview>;

export function boardTableState(
  table: TableCompositionView[],
  drafts: DraftedCompositionView[],
  activity: TurnActivitySnapshot | undefined,
  showTotal: boolean,
) {
  const activityByIndex = new Map(
    activity?.compositionActivities?.map((row) => [row.tableIndex, row]),
  );
  const remote = new Map<number, DraftCompositionSnapshot>();
  const stagedNewDrafts: ScoredDraft<DraftCompositionSnapshot>[] = [];
  for (const draft of activity?.draftCompositions ?? []) {
    if (draft.tableIndex === undefined) {
      stagedNewDrafts.push({ ...draft, ...draftPreview(buildHandEntries(draft.cards)) });
    } else {
      remote.set(draft.tableIndex, draft);
    }
  }

  const newCompositions = drafts.map((draft) => ({
    ...draft,
    ...draftPreview(draft.entries, draft.manualOrder),
  }));

  const compositions: VisibleTableComposition[] = table.map((composition) => {
    const preview = remote.get(composition.tableIndex);
    return {
      ...composition,
      interactive: composition.draft !== undefined,
      draftPlayerId: preview ? activity?.playerId : undefined,
      draft:
        composition.draft ??
        (preview ? draftPreviewForComposition(composition.snapshot, preview) : undefined),
    };
  });

  // A reclaim swaps one card for a joker. Only count the joker when it is played.
  let stagedCardCount = 0;
  for (const draft of newCompositions) stagedCardCount += draft.entries.length;
  for (const draft of stagedNewDrafts) stagedCardCount += draft.cards.length;
  for (const { draft } of compositions) {
    if (!draft) continue;
    for (const addition of draft.additions) stagedCardCount += addition.entries.length;
  }

  // An absent total is hidden. A null total shows '?' until every joker is resolved.
  const total = showTotal ? draftTotal(compositions, stagedNewDrafts, newCompositions) : undefined;
  return {
    compositions,
    activityByIndex,
    stagedNewDrafts,
    newCompositions,
    stagedCardCount,
    total,
    activity,
    showTotal,
  };
}

function draftTotal(
  table: VisibleTableComposition[],
  remote: { pointTotal: number | null }[],
  local: { pointTotal: number | null }[],
) {
  let total: number | undefined;
  for (const group of [remote, local]) {
    for (const { pointTotal } of group) {
      if (pointTotal === null) return null;
      total = (total ?? 0) + pointTotal;
    }
  }
  for (const { snapshot, draft } of table) {
    if (!draft || (!draft.additions.length && !draft.reclaims.length)) continue;
    const points = draftCompositionPointTotal(
      cardsWithTableDraft(snapshot, draft),
      snapshot.type,
      snapshot.cards,
    );
    if (points === null) return null;
    total = (total ?? 0) + points;
  }
  return total;
}
