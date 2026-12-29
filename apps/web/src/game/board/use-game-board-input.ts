import { vibrate } from "#/lib/haptics";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { inProgress } from "@compositions/game";
import { useRef, useState, type RefObject } from "react";
import { useCardDrag } from "#/game/board/drag/use-card-drag";
import { createDragStore, type DragSource } from "#/game/board/drag/drag-store";
import { type CardSnapshot } from "@compositions/protocol";
import { type HandEntry, FACE_DOWN_CARD } from "#/game/cards/card";
import { applyPlacement, placements } from "./drafts/placement";
import {
  tableIndexFromDropId,
  DISCARD_DROP_ID,
  HAND_DROP_ID,
  DRAW_DRAG_IDS,
} from "#/game/board/drag/drop-targets";
import { draftTarget, placeDraftCard, type DraftTarget } from "#/game/board/drag/drop";
import {
  type DraftComposition,
  insertHandKeyIntoDraft,
  removeHandKeyFromDrafts,
} from "#/game/board/drafts/edit";
import { findNewHandEntry, handEntryOrder } from "./hand-order";
import type { GameBoardOptions } from "./board-state";
import { useGameBoard } from "./use-game-board";
import { useBoardSelection } from "./use-board-selection";
import { playGameSound } from "#/game/audio/game-sounds";

type CardDrag = {
  type: "hand";
  key: string;
  baselineDrafts: DraftComposition[];
  fromDraft: boolean;
};
type ActiveDrag = { baselineOrder: string[] } & (
  | { type: "draw"; card: CardSnapshot | null; baselineHand: HandEntry[] }
  | CardDrag
);

export function useGameBoardInput(
  options: GameBoardOptions,
  boardRef: RefObject<HTMLElement | null>,
) {
  const { game, turnState, onDrawFromDeck, onDrawFromDiscard } = options;
  const [dragStore] = useState(createDragStore);
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const didReorder = useRef(false);
  const board = useGameBoard(options, drag?.baselineOrder);
  const { hand, staged, draftCompositions, moveCard, updateDraft } = board;
  const selection = useBoardSelection(options, board, boardRef);
  const menu = selection.handMenu;
  const canUseHand = () =>
    game?.phase === inProgress &&
    !!game.hand.length &&
    !drag &&
    !document.querySelector(
      '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
    );
  useHotkeys(
    [
      {
        hotkey: "Escape",
        callback: selection.clear,
        options: { enabled: () => !!menu?.clear && canUseHand() },
      },
      {
        hotkey: "S",
        callback: () => menu?.sort(),
        options: { enabled: canUseHand, requireReset: true },
      },
      {
        hotkey: "Mod+Z",
        callback: () => menu?.undo?.(),
        options: { enabled: () => !!menu?.undo && canUseHand() },
      },
      {
        hotkey: { default: "Mod+Shift+Z", alternates: ["Mod+Y"] },
        callback: () => menu?.redo?.(),
        options: { enabled: () => !!menu?.redo && canUseHand() },
      },
      {
        hotkey: "R",
        callback: () => menu?.reset?.(),
        options: { enabled: () => !!menu?.reset && canUseHand() },
      },
    ],
    { ignoreInputs: true, ignoreDefaultPrevented: true },
  );
  const handKeys = new Set(board.sortableIds);
  const drawn = drag?.type === "draw" ? findNewHandEntry(drag.baselineHand, hand) : null;

  function onDragStart(active: DragSource) {
    selection.clear();
    selection.cancelTap();
    didReorder.current = false;
    const source = active.drawSource;
    const baselineOrder = handEntryOrder(hand);

    if (source === "deck" || source === "discard") {
      const card = source === "discard" ? game?.discardPile[0] : null;
      if (card === undefined) return;
      playGameSound("card-pickup");
      dragStore.setState(() => ({
        id: DRAW_DRAG_IDS[source],
        over: null,
      }));
      setDrag({ type: "draw", card, baselineHand: hand, baselineOrder });
      if (source === "deck") onDrawFromDeck();
      else onDrawFromDiscard();
    } else if (board.allEntryByKey.has(active.id)) {
      playGameSound("card-pickup");
      dragStore.setState(() => ({
        id: active.id,
        card: board.allEntryByKey.get(active.id)?.card,
        over: null,
      }));
      setDrag({
        type: "hand",
        key: active.id,
        baselineOrder,
        baselineDrafts: draftCompositions,
        fromDraft: staged.has(active.id),
      });
    }
  }

  function placeInDraft(
    { key, baselineDrafts }: CardDrag,
    target: DraftTarget | null,
    preview: boolean,
  ) {
    if (target?.type !== "draft") return false;
    const row = board.table.newCompositions.find((draft) => draft.id === target.id);
    if (!row) return false;
    const reordering = row.handKeys.includes(key);
    // Inside a draft only the faces move until release. An incoming card
    // needs one extra slot, which becomes its initial destination.
    if (preview && reordering) return false;

    const order = handEntryOrder(row.displayEntries);
    if (reordering && (target.overKey ?? order.at(-1)) === key) {
      // The card can already occupy the last slot when released over padding.
      updateDraft((current) => current);
      return true;
    }
    // A joker dropped on either end of a sorted run extends that end.
    // Put the low card first when inserting before it in ascending order.
    if (
      !reordering &&
      row.sortedRun &&
      target.overKey === order.at(-1) &&
      board.allEntryByKey.get(key)?.card.isJoker
    )
      order.reverse();
    updateDraft((current) => {
      // Leaving a preview must not change the order of the draft we crossed.
      const visible = (reordering ? current : baselineDrafts).map((draft) =>
        draft.id === row.id
          ? { ...draft, handKeys: order, manualOrder: reordering || draft.manualOrder }
          : draft,
      );
      return insertHandKeyIntoDraft(visible, key, row.id, target.overKey);
    }, preview);
    return true;
  }

  function onDragOver(id: string | null) {
    if (!drag) return;
    if (drag.type === "draw") {
      if (!drawn) return;
      if (!id || id === DISCARD_DROP_ID) {
        board.orderHand(drag.baselineOrder);
        didReorder.current = false;
      } else if (handKeys.has(id)) {
        moveCard(drawn.key, id);
        didReorder.current = true;
      }
      return;
    }
    if (!id) return;
    const { key, fromDraft, baselineDrafts } = drag;
    const overCard = handKeys.has(id);
    if (id === HAND_DROP_ID || overCard) {
      if (fromDraft && !turnState.canDiscard) return;
      if (staged.has(key)) updateDraft(() => removeHandKeyFromDrafts(baselineDrafts, key), true);
      if (overCard && key !== id) {
        moveCard(key, id);
        didReorder.current = true;
      }
      return;
    }
    if (!turnState.canDiscard) return;

    if (placeInDraft(drag, draftTarget(id, staged), true)) return key;
  }

  function finishDrag(id: string | null) {
    setDrag(null);
    if (!drag) return;
    if (drag.type === "draw") {
      // The draw is committed at pickup, even when its placement is canceled.
      if (!drawn || !id || id === DISCARD_DROP_ID) board.orderHand(drag.baselineOrder);
      // The pointer can reach the hand before the card arrives. If no preview
      // ran for this draw, apply its final position once on release.
      else if (!didReorder.current && handKeys.has(id)) moveCard(drawn.key, id);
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
      vibrate("place");
      updateDraft(() => baselineDrafts);
      void board.discard(key);
      return;
    }
    if (id === key) {
      // The preview already placed the card. A quick release can arrive
      // before React has committed the switch between the hand and draft.
      playGameSound("card-place");
      updateDraft((current) => current);
      return;
    }
    if (id === HAND_DROP_ID || overCard) {
      playGameSound("card-place");
      const alreadyReturned = fromDraft && !staged.has(key);
      updateDraft(() => removeHandKeyFromDrafts(baselineDrafts, key));
      if (overCard && !alreadyReturned && !didReorder.current) moveCard(key, id);
      return;
    }
    const target = draftTarget(id, staged);
    const tableIndex =
      target?.type === "table"
        ? target.target.compositionIndex
        : (staged.get(id)?.tableIndex ?? tableIndexFromDropId(id));
    const row = tableIndex === null ? undefined : board.table.compositions[tableIndex];
    const entry = board.allEntryByKey.get(key);
    // Only an edit within the same row should preserve manual placement.
    const source = baselineDrafts.find((draft) => draft.handKeys.includes(key));
    if (row && entry && game && source?.tableIndex !== row.tableIndex) {
      const choices = placements(row.snapshot, row.draft, [entry]);
      const choice = choices[0];
      if (choices.length === 1 && choice) {
        playGameSound("card-place");
        const id = board.newDraftId();
        updateDraft(() =>
          applyPlacement(baselineDrafts, game.activeCompositions, row.tableIndex, choice, id),
        );
        return;
      }
    }
    if (!target || !entry) {
      board.orderHand(baselineOrder);
      updateDraft(() => baselineDrafts);
      return;
    }
    playGameSound("card-place");
    if (placeInDraft(drag, target, false)) return;
    const newId = board.newDraftId();
    updateDraft(() =>
      placeDraftCard(baselineDrafts, key, target, game?.activeCompositions ?? [], newId),
    );
  }

  const overlay =
    drag?.type === "draw"
      ? { card: drawn?.card ?? drag.card ?? FACE_DOWN_CARD, faceDown: !drawn && !drag.card }
      : drag
        ? board.allEntryByKey.get(drag.key)
        : undefined;

  const input = useCardDrag(boardRef, dragStore, {
    tapHand: selection.toggle,
    start: onDragStart,
    hover: onDragOver,
    finish: finishDrag,
  });
  return {
    board,
    selection,
    overlay: overlay && { card: overlay.card, faceDown: "faceDown" in overlay && overlay.faceDown },
    revealedHandKey: drawn?.key,
    input,
    dragStore,
  };
}
