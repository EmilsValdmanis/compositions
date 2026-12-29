import { cardName } from "#/game/cards/card-name";
import { vibrate } from "#/lib/haptics";
import { minimumOpeningPoints } from "@compositions/game";
import { m } from "#/paraglide/messages.js";
import { applyPlacement, type Placement } from "./drafts/placement";
import { useTapMotion } from "#/game/board/motion/use-tap-motion";
import { useState, type RefObject } from "react";
import type { GameBoardOptions } from "./board-state";
import type { useGameBoard } from "./use-game-board";
import { type DraftTarget, placeDraftCard } from "#/game/board/drag/drop";
import { handEntryOrder } from "./hand-order";
import { removeHandKeyFromDrafts } from "#/game/board/drafts/edit";
import { playGameSound } from "#/game/audio/game-sounds";

type Board = ReturnType<typeof useGameBoard>;

// Taps and drags use the same occurrence keys, planner, and atomic discard.
// Nothing selected here is sent to other players until it becomes a draft.
export function useBoardSelection(
  options: GameBoardOptions,
  board: Board,
  boardRef: RefObject<HTMLElement | null>,
) {
  const { game, playerId, turnState } = options;
  const motion = useTapMotion(boardRef, game);
  const scope =
    turnState.canDiscard && game && game.turn.playerId === playerId ? board.scope : null;
  const [picked, setPicked] = useState<{ scope: string; keys: string[] } | null>(null);
  const [byRank, setByRank] = useState(true);
  const selected =
    picked && picked.scope === scope
      ? picked.keys.flatMap(
          (key) => board.availableHandEntries.find((entry) => entry.key === key) ?? [],
        )
      : [];
  const keys = handEntryOrder(selected);

  function turnPrompt() {
    if (board.readyToDiscard) return m.board_ready();
    // Only the exact draft rejected on discard may ask the player to fix it.
    if (!board.validation) return null;
    if (board.validation.message) return board.validation.message;
    if (board.requiredKey) {
      const required = board.allEntryByKey.get(board.requiredKey);
      if (required) return m.board_play_card({ card: cardName(required.card) });
    }
    if (board.needsOwnGroup) return m.board_own_group();
    const total = board.table.total;
    if (total != null && total < minimumOpeningPoints) {
      return m.board_opening_remaining({ count: minimumOpeningPoints - total });
    }
    return board.validation.fallback ?? null;
  }

  function clear() {
    setPicked(null);
  }

  function toggle(key: string) {
    if (!scope) return;
    if (board.staged.has(key)) {
      motion.beforeReflow();
      board.updateDraft((current) => removeHandKeyFromDrafts(current, key));
      clear();
      playGameSound("card-place");
      return;
    }
    const remove = keys.includes(key);
    setPicked({ scope, keys: remove ? keys.filter((id) => id !== key) : [...keys, key] });
    playGameSound(remove ? "card-place" : "card-pickup");
  }

  function place(target: DraftTarget) {
    if (!scope || !game || !keys.length) return;
    motion.beforeReflow();
    const id = board.newDraftId();
    board.updateDraft((current) => {
      if (target.type === "new") return [...current, { id, handKeys: keys, tableIndex: null }];
      return keys.reduce(
        (drafts, key) => placeDraftCard(drafts, key, target, game.activeCompositions, id),
        current,
      );
    });
    clear();
    playGameSound("card-place");
  }

  function draw(from: "deck" | "discard") {
    if (!(from === "deck" ? turnState.canDrawDeck : turnState.canDrawDiscard)) return;
    playGameSound("card-pickup");
    motion.capture({ source: from });
    if (from === "deck") options.onDrawFromDeck();
    else options.onDrawFromDiscard();
  }

  function placeOnTable(compositionIndex: number, placement: Placement) {
    if (!scope || !game || !keys.length) return;
    motion.beforeReflow();
    const id = board.newDraftId();
    board.updateDraft((current) =>
      applyPlacement(current, game.activeCompositions, compositionIndex, placement, id),
    );
    clear();
    playGameSound("card-place");
  }

  const discardable =
    !board.requiredKey && selected.length === 1 && !selected[0]?.isVirtual
      ? selected[0]
      : undefined;
  function discard() {
    if (!discardable) return;
    vibrate("place");
    motion.capture({ source: "player", card: discardable.card });
    clear();
    void board.discard(discardable.key);
  }

  function edit(action: (() => void) | null) {
    if (!action) return null;
    return () => {
      motion.beforeReflow();
      clear();
      action();
    };
  }

  function sort() {
    const next = board.hand.toSorted(({ card: a }, { card: b }) => {
      const rank = (b.rank ?? 14) - (a.rank ?? 14);
      const suit = (b.suit ?? 4) - (a.suit ?? 4);
      return byRank ? rank || suit : suit || rank;
    });
    motion.beforeReflow();
    board.orderHand(handEntryOrder(next));
    setByRank(!byRank);
  }

  return {
    pendingTap: motion.pending,
    cancelTap: motion.cancel,
    selected,
    keys,
    canStartGroup: selected.length > 1 || Boolean(selected[0]?.isVirtual),
    requiredKey: board.requiredKey,
    turnPrompt,
    canSelect: Boolean(scope),
    clear,
    toggle,
    place,
    placeOnTable,
    draw,
    discardable,
    discard,
    handMenu: game
      ? {
          sort,
          byRank,
          clear: keys.length ? clear : null,
          undo: edit(board.undo),
          redo: edit(board.redo),
          reset: edit(board.draftCompositions.length ? board.resetDraft : null),
        }
      : null,
  };
}
