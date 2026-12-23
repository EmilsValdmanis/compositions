import type { CompositionSnapshot } from "@compositions/protocol";
import {
  type TableCompositionEdge,
  compositionIdFromDropId,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionEdgeTargetFromDropId,
  tableCompositionJokerTargetFromDropId,
} from "#/components/game/board-drop-targets";
import {
  type DraftComposition,
  insertHandKeyIntoDraft,
  moveDraftCompositionInsertIndex,
  removeHandKeyFromDrafts,
  setDraftCardInsertIndex,
  setDraftCardReclaimTarget,
  tableCompositionInsertIndexForEdge,
} from "#/components/game/game-board-view-state";

type TableTarget = { compositionIndex: number } & (
  | { edge: TableCompositionEdge }
  | { jokerIndex: number }
);

export type DraftTarget =
  | { type: "new" }
  | { type: "draft"; id: string; overKey?: string }
  | { type: "table"; target: TableTarget };

export function draftTarget(
  overId: string,
  staged: Map<string, DraftComposition>,
): DraftTarget | null {
  if (overId === NEW_COMPOSITION_DROP_ID) return { type: "new" };
  const draft = staged.get(overId);
  if (draft) return { type: "draft", id: draft.id, overKey: overId };
  const id = compositionIdFromDropId(overId);
  if (id) return { type: "draft", id };
  const target =
    tableCompositionEdgeTargetFromDropId(overId) ?? tableCompositionJokerTargetFromDropId(overId);
  return target ? { type: "table", target } : null;
}

export function placeDraftCard(
  drafts: DraftComposition[],
  key: string,
  drop: DraftTarget,
  table: CompositionSnapshot[],
  newId: string,
): DraftComposition[] {
  if (drop.type === "new") {
    return [
      ...removeHandKeyFromDrafts(drafts, key),
      { id: newId, handKeys: [key], tableIndex: null },
    ];
  }
  if (drop.type === "draft") {
    const next = insertHandKeyIntoDraft(drafts, key, drop.id, drop.overKey);
    const target = drafts.find((draft) => draft.id === drop.id);
    return !drop.overKey && target && target.tableIndex !== null
      ? moveDraftCompositionInsertIndex(
          next,
          target.id,
          target.insertIndex ?? target.handKeys.length,
        )
      : next;
  }

  const target = drop.target;
  const tableIndex = target.compositionIndex;
  const composition = table[tableIndex];
  if (!composition) return drafts;
  const existing = drafts.find((draft) => draft.tableIndex === tableIndex);
  const id = existing?.id ?? newId;
  const insertIndex =
    "edge" in target
      ? tableCompositionInsertIndexForEdge(composition, target.edge)
      : composition.cards.length;
  const next = existing
    ? insertHandKeyIntoDraft(drafts, key, id)
    : [...removeHandKeyFromDrafts(drafts, key), { id, handKeys: [key], tableIndex, insertIndex }];

  return "jokerIndex" in target
    ? setDraftCardReclaimTarget(next, id, key, target.jokerIndex)
    : setDraftCardInsertIndex(next, id, key, insertIndex);
}
