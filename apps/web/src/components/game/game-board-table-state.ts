import type {
  CardSnapshot,
  DraftCompositionSnapshot,
  TurnActivitySnapshot,
} from "@compositions/protocol";
import { draftCompositionPointTotal, isCompleteDraftComposition } from "@compositions/game";
import type {
  DraftedCompositionView,
  TableCompositionView,
} from "#/components/game/game-board-view-state";
import { cardsWithTableDraft, draftPreviewForComposition } from "#/components/game/table-draft";

export type VisibleTableComposition = TableCompositionView & {
  interactive: boolean;
  draftPlayerId?: string;
};

function draftScore(cards: CardSnapshot[]) {
  return {
    pointTotal: draftCompositionPointTotal(cards),
    complete: isCompleteDraftComposition(cards),
  };
}

export type ScoredDraft<T> = T & ReturnType<typeof draftScore>;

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
      stagedNewDrafts.push({ ...draft, ...draftScore(draft.cards) });
    } else {
      remote.set(draft.tableIndex, draft);
    }
  }

  const newCompositions = drafts.map((draft) => ({
    ...draft,
    ...draftScore(draft.entries.map((entry) => entry.card)),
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

  // An absent total is hidden. A null total shows '?' until every joker is resolved.
  const total = showTotal ? draftTotal(compositions, stagedNewDrafts, newCompositions) : undefined;
  return {
    compositions,
    activityByIndex,
    stagedNewDrafts,
    newCompositions,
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
