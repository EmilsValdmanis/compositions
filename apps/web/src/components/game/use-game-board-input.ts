import { useId, useRef, useState } from "react";
import type { DragEndEvent, DragOverEvent, DragStartEvent } from "@dnd-kit/core";
import { type CardSnapshot } from "@compositions/protocol";
import { type HandEntry, FACE_DOWN_CARD } from "#/components/game/card";
import { DISCARD_DROP_ID, HAND_DROP_ID } from "#/components/game/board-drop-targets";
import { boardCollisions, useBoardSensors } from "#/components/game/board-dnd";
import { draftTarget, placeDraftCard } from "#/components/game/board-drop";
import {
  type DraftComposition,
  findNewHandEntry,
  handEntryOrder,
  insertHandKeyIntoDraft,
  removeHandKeyFromDrafts,
} from "#/components/game/game-board-view-state";
import { type GameBoardOptions, useGameBoard } from "#/components/game/use-game-board";
import { playGameSound } from "#/lib/game-sounds";

type ActiveDrag = { baselineOrder: string[] } & (
  | { type: "draw"; card: CardSnapshot | null; baselineHand: HandEntry[] }
  | { type: "hand"; key: string; baselineDrafts: DraftComposition[]; fromDraft: boolean }
);

export function useGameBoardInput(options: GameBoardOptions) {
  const id = useId();
  const sensors = useBoardSensors();
  const { game, turnState, guidance, onDrawFromDeck, onDrawFromDiscard } = options;
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const lastOver = useRef<string | null | undefined>(undefined);
  const didReorder = useRef(false);
  const board = useGameBoard(options, drag !== null);
  const { hand, staged, draftCompositions, moveCard, updateDraft } = board;
  const handKeys = new Set(board.sortableIds);
  const drawn = drag?.type === "draw" ? findNewHandEntry(drag.baselineHand, hand) : null;

  function onDragStart({ active }: DragStartEvent) {
    lastOver.current = undefined;
    didReorder.current = false;
    const source = active.data.current?.drawSource;
    const baselineOrder = handEntryOrder(hand);

    if (source === "deck" || source === "discard") {
      const card = source === "discard" ? game?.discardPile[0] : null;
      if (card === undefined) return;
      playGameSound("card-pickup");
      guidance?.onDrawDragStateChange(true);
      setDrag({ type: "draw", card, baselineHand: hand, baselineOrder });
      if (source === "deck") onDrawFromDeck();
      else onDrawFromDiscard();
    } else if (typeof active.id === "string" && board.allEntryByKey.has(active.id)) {
      playGameSound("card-pickup");
      setDrag({
        type: "hand",
        key: active.id,
        baselineOrder,
        baselineDrafts: draftCompositions,
        fromDraft: staged.has(active.id),
      });
    }
  }

  function onDragOver({ over }: DragOverEvent) {
    if (!drag || (drag.type === "draw" && !drawn)) return;
    const id = typeof over?.id === "string" ? over.id : null;
    if (lastOver.current === id) return;
    lastOver.current = id;

    if (drag.type === "draw") {
      if (!id || id === DISCARD_DROP_ID) board.orderHand(drag.baselineOrder);
      else if (drawn) moveCard(drawn.key, id);
      return;
    }
    if (!id) return;
    const { key, fromDraft } = drag;
    const overCard = handKeys.has(id);
    if (!fromDraft && overCard && key !== id) {
      moveCard(key, id);
      didReorder.current = true;
      return;
    }
    if (!turnState.canDiscard) return;
    if (fromDraft && (id === HAND_DROP_ID || overCard)) {
      updateDraft((current) => removeHandKeyFromDrafts(current, key), true);
      if (overCard && key !== id) moveCard(key, id);
      return;
    }

    // Open one gap when entering a draft. Sortable previews moves inside it
    // without mutating state on alternating collisions.
    const target = draftTarget(id, staged);
    if (target?.type !== "draft" || staged.get(key)?.id === target.id) return;
    if (!draftCompositions.some((draft) => draft.id === target.id && draft.tableIndex === null))
      return;
    updateDraft((current) => insertHandKeyIntoDraft(current, key, target.id, target.overKey), true);
  }

  function finishDrag(id: string | null) {
    setDrag(null);
    if (!drag) return;
    if (drag.type === "draw") {
      // The draw is committed at pickup, even when its placement is canceled.
      guidance?.onDrawDragStateChange(false);
      guidance?.onDrawSettled();
      if (!drawn || !id || id === DISCARD_DROP_ID) board.orderHand(drag.baselineOrder);
      return;
    }
    const { key, baselineOrder, baselineDrafts, fromDraft } = drag;
    if (!id) {
      board.orderHand(baselineOrder);
      updateDraft(() => baselineDrafts);
      return;
    }
    const overCard = handKeys.has(id);
    if (!turnState.canDiscard) {
      if (overCard && key !== id && !didReorder.current) {
        moveCard(key, id);
        playGameSound("card-place");
      }
      return;
    }
    if (id === DISCARD_DROP_ID) {
      void board.discard(key);
      return;
    }
    if (id === HAND_DROP_ID || overCard) {
      playGameSound("card-place");
      const alreadyReturned = fromDraft && !staged.has(key);
      updateDraft((current) => removeHandKeyFromDrafts(current, key));
      if (overCard && key !== id && !alreadyReturned && !didReorder.current) moveCard(key, id);
      return;
    }
    const target = draftTarget(id, staged);
    if (!target || !board.allEntryByKey.has(key)) return;
    playGameSound("card-place");
    const newId = board.newDraftId();
    updateDraft((current) =>
      placeDraftCard(current, key, target, game?.activeCompositions ?? [], newId),
    );
  }

  const overlay =
    drag?.type === "draw"
      ? { card: drawn?.card ?? drag.card ?? FACE_DOWN_CARD, faceDown: !drawn && !drag.card }
      : drag
        ? board.allEntryByKey.get(drag.key)
        : undefined;

  return {
    board,
    overlay: overlay && { card: overlay.card, faceDown: "faceDown" in overlay && overlay.faceDown },
    revealedHandKey: drawn?.key,
    input: {
      id,
      sensors,
      collisionDetection: boardCollisions(handKeys),
      onDragStart,
      onDragOver,
      onDragEnd: ({ over }: DragEndEvent) =>
        finishDrag(typeof over?.id === "string" ? over.id : null),
      onDragCancel: () => finishDrag(null),
    },
  };
}
