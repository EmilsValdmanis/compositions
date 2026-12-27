import { vibrate } from "#/lib/haptics";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { inProgress } from "@compositions/game";
import { useRef, useState, type RefObject } from "react";
import { useCardDrag } from "./use-card-drag";
import { createDragStore, type DragSource } from "./board-dnd";
import { type CardSnapshot } from "@compositions/protocol";
import { type HandEntry, FACE_DOWN_CARD } from "#/components/game/card";
import { DISCARD_DROP_ID, HAND_DROP_ID } from "#/components/game/board-drop-targets";
import { draftTarget, placeDraftCard } from "#/components/game/board-drop";
import {
  type DraftComposition,
  findNewHandEntry,
  handEntryOrder,
  insertHandKeyIntoDraft,
  removeHandKeyFromDrafts,
} from "#/components/game/game-board-view-state";
import { type GameBoardOptions, useGameBoard } from "#/components/game/use-game-board";
import { useBoardSelection } from "./use-board-selection";
import { playGameSound } from "#/lib/game-sounds";

type ActiveDrag = { baselineOrder: string[] } & (
  | { type: "draw"; card: CardSnapshot | null; baselineHand: HandEntry[] }
  | { type: "hand"; key: string; baselineDrafts: DraftComposition[]; fromDraft: boolean }
);

export function useGameBoardInput(
  options: GameBoardOptions,
  boardRef: RefObject<HTMLElement | null>,
) {
  const { game, turnState, onDrawFromDeck, onDrawFromDiscard } = options;
  const [dragStore] = useState(createDragStore);
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const lastOver = useRef<string | null | undefined>(undefined);
  const didReorder = useRef(false);
  const board = useGameBoard(options, drag !== null);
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
        hotkey: { default: "R", alternates: ["Mod+Z"] },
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
    lastOver.current = undefined;
    didReorder.current = false;
    const source = active.drawSource;
    const baselineOrder = handEntryOrder(hand);

    if (source === "deck" || source === "discard") {
      const card = source === "discard" ? game?.discardPile[0] : null;
      if (card === undefined) return;
      playGameSound("card-pickup");
      dragStore.setState(() => ({
        id: card ? "discard-draw" : "draw-pile",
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

  function onDragOver(id: string | null) {
    if (!drag || (drag.type === "draw" && !drawn)) return;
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

    // Open one gap when entering a draft. Wait for release to reorder cards
    // within it so overlapping targets cannot repeatedly swap their positions.
    const target = draftTarget(id, staged);
    if (target?.type !== "draft" || staged.get(key)?.id === target.id) return;
    if (!draftCompositions.some((draft) => draft.id === target.id && draft.tableIndex === null))
      return;
    updateDraft((current) => insertHandKeyIntoDraft(current, key, target.id, target.overKey), true);
  }

  function finishDrag(id: string | null) {
    dragStore.setState(() => null);
    setDrag(null);
    if (!drag) return;
    if (drag.type === "draw") {
      // The draw is committed at pickup, even when its placement is canceled.
      if (!drawn || !id || id === DISCARD_DROP_ID) board.orderHand(drag.baselineOrder);
      // The pointer can reach the hand before the card arrives. If no preview
      // ran for this draw, apply its final position once on release.
      else if (lastOver.current === undefined && handKeys.has(id)) moveCard(drawn.key, id);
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
    // Hover already inserted incoming cards. Replay that insertion once from
    // the original draft, and only reorder existing cards against the visible run.
    const row =
      target.type === "draft" && target.overKey !== key
        ? board.table.newCompositions.find((draft) => draft.id === target.id)
        : undefined;
    updateDraft((current) => {
      let drafts = current;
      if (
        row &&
        !baselineDrafts.some((draft) => draft.id === row.id && draft.handKeys.includes(key))
      ) {
        drafts = baselineDrafts;
      } else if (row && row.displayEntries !== row.entries) {
        drafts = current.map((draft) =>
          draft.id === row.id ? { ...draft, handKeys: handEntryOrder(row.displayEntries) } : draft,
        );
      }
      return placeDraftCard(drafts, key, target, game?.activeCompositions ?? [], newId);
    });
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
