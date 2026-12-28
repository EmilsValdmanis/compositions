import type { TableCompositionEdge } from "#/game/board/drag/drop-targets";
import type { CompositionSnapshot } from "@compositions/protocol";
import { moveItem } from "#/game/board/hand-order";

export type DraftComposition = {
  id: string;
  handKeys: string[];
  tableIndex: number | null;
  manualOrder?: boolean;
  insertIndex?: number;
  cardInsertIndices?: Record<string, number>;
  reclaimTargets?: Record<string, number>;
};

export function removeHandKeyFromDrafts(compositions: DraftComposition[], handKey: string) {
  if (!compositions.some((draft) => draft.handKeys.includes(handKey))) return compositions;

  function withoutCard(placements?: Record<string, number>) {
    if (!placements) return;
    const remaining = { ...placements };
    delete remaining[handKey];
    return Object.keys(remaining).length ? remaining : undefined;
  }

  return compositions.flatMap((draft) => {
    const handKeys = draft.handKeys.filter((key) => key !== handKey);
    if (!handKeys.length) return [];
    return {
      ...draft,
      handKeys,
      cardInsertIndices: withoutCard(draft.cardInsertIndices),
      reclaimTargets: withoutCard(draft.reclaimTargets),
    };
  });
}

export function insertHandKeyIntoDraft(
  compositions: DraftComposition[],
  handKey: string,
  targetCompositionId: string,
  overHandKey?: string,
) {
  const target = compositions.find((draft) => draft.id === targetCompositionId);
  if (!target) return compositions;

  const from = target.handKeys.indexOf(handKey);
  const to = overHandKey ? target.handKeys.indexOf(overHandKey) : -1;
  if (from >= 0) {
    if (target.handKeys.length === 1) return compositions;
    if (overHandKey) {
      if (to < 0 || from === to) return compositions;
      return compositions.map((draft) =>
        draft === target ? { ...draft, handKeys: moveItem(draft.handKeys, from, to) } : draft,
      );
    }
  }

  // Removing first also clears any previous edge or joker assignment.
  return removeHandKeyFromDrafts(compositions, handKey).map((draft) => {
    if (draft.id !== targetCompositionId) return draft;
    const at = to < 0 ? draft.handKeys.length : to;
    return { ...draft, handKeys: draft.handKeys.toSpliced(at, 0, handKey) };
  });
}

export function moveDraftCompositionInsertIndex(
  compositions: DraftComposition[],
  compositionId: string,
  insertIndex: number,
) {
  return compositions.map((composition) =>
    composition.id === compositionId
      ? {
          ...composition,
          insertIndex,
        }
      : composition,
  );
}

export function setDraftCardInsertIndex(
  draftCompositions: DraftComposition[],
  compositionId: string,
  handKey: string,
  insertIndex: number,
): DraftComposition[] {
  return draftCompositions.map((composition) => {
    if (composition.id !== compositionId) {
      return composition;
    }
    return {
      ...composition,
      cardInsertIndices: {
        ...composition.cardInsertIndices,
        [handKey]: insertIndex,
      },
      reclaimTargets: Object.fromEntries(
        Object.entries(composition.reclaimTargets ?? {}).filter(([key]) => key !== handKey),
      ),
    };
  });
}

export function setDraftCardReclaimTarget(
  draftCompositions: DraftComposition[],
  compositionId: string,
  handKey: string,
  jokerIndex: number,
): DraftComposition[] {
  return draftCompositions.map((composition) => {
    if (composition.id !== compositionId) {
      return composition;
    }

    const nextCardInsertIndices = Object.fromEntries(
      Object.entries(composition.cardInsertIndices ?? {}).filter(([key]) => key !== handKey),
    );

    return {
      ...composition,
      cardInsertIndices:
        Object.keys(nextCardInsertIndices).length > 0 ? nextCardInsertIndices : undefined,
      reclaimTargets: {
        ...composition.reclaimTargets,
        [handKey]: jokerIndex,
      },
    };
  });
}

export function tableCompositionInsertIndexForEdge(
  composition: CompositionSnapshot,
  edge: TableCompositionEdge,
) {
  // Runs are stored low to high, so the left edge extends the high end.
  const first = composition.type === "run" ? "end" : "start";
  return edge === first ? 0 : composition.cards.length;
}
