import { vibrate } from "#/lib/haptics";
import { minimumOpeningPoints } from "@compositions/game";
import { m } from "#/paraglide/messages.js";
import { cardsEqual } from "./card";
import { useTapMotion } from "./use-tap-motion";
import { createContext, useState, type RefObject } from "react";
import type { GameBoardOptions, useGameBoard } from "./use-game-board";
import { type DraftTarget, placeDraftCard } from "./board-drop";
import { handEntryOrder, removeHandKeyFromDrafts } from "./game-board-view-state";
import { playGameSound } from "#/lib/game-sounds";

type Board = ReturnType<typeof useGameBoard>;

// Taps and drags use the same occurrence keys, planner, and atomic discard.
// Nothing selected here is sent to other players until it becomes a draft.
export function useBoardSelection(
  options: GameBoardOptions,
  board: Board,
  boardRef: RefObject<HTMLElement | null>,
) {
  const { game, playerId, turnState, guidance } = options;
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
  // A practice turn has one target run. Combining input methods should
  // finish that run even if a player dragged just one of its cards first.
  const guidingRun = guidance?.stage === "compose";
  const practiceDraft = guidingRun ? board.table.newCompositions[0] : undefined;

  function turnPrompt() {
    if (board.readyToDiscard) return m.board_ready();
    if (board.requiredKey) return m.board_use_discard();
    const total = board.table.total;
    if (total != null && total < minimumOpeningPoints) {
      return m.board_opening_remaining({ count: minimumOpeningPoints - total });
    }
    return m.board_select();
  }

  function canStage(key: string) {
    if (!guidance?.targetRun) return true;
    const entry = board.allEntryByKey.get(key);
    return Boolean(entry && guidance.targetRun.some((card) => cardsEqual(card, entry.card)));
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
    if (guidingRun && !canStage(key)) return;
    const remove = keys.includes(key);
    setPicked({ scope, keys: remove ? keys.filter((id) => id !== key) : [...keys, key] });
    playGameSound(remove ? "card-place" : "card-pickup");
  }

  function place(request: DraftTarget) {
    if (!scope || !game || !keys.length) return;
    if (guidance && request.type === "table") return;
    const target: DraftTarget = practiceDraft ? { type: "draft", id: practiceDraft.id } : request;
    motion.beforeReflow();
    const id = board.newDraftId();
    board.updateDraft((current) => {
      if (target.type === "new") return [...current, { id, handKeys: keys, tableIndex: null }];
      // The planner inserts successive cards at index zero in reverse order.
      const order =
        target.type === "table" && "edge" in target.target && target.target.edge === "start"
          ? keys.toReversed()
          : keys;
      return order.reduce(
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
    guidance?.onDrawSettled();
  }

  const discardable =
    !board.requiredKey &&
    guidance?.stage !== "compose" &&
    selected.length === 1 &&
    !selected[0]?.isVirtual
      ? selected[0]
      : undefined;
  function discard() {
    if (!discardable) return;
    vibrate("place");
    motion.capture({ source: "player", card: discardable.card });
    clear();
    void board.discard(discardable.key);
  }

  function reset() {
    motion.beforeReflow();
    board.resetDraft();
  }

  function sort() {
    const next = board.hand.toSorted(({ card: a }, { card: b }) => {
      const rank = (a.rank ?? 14) - (b.rank ?? 14);
      const suit = (a.suit ?? 4) - (b.suit ?? 4);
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
    canStartGroup: !guidance && (selected.length > 1 || Boolean(selected[0]?.isVirtual)),
    requiredKey: board.requiredKey,
    turnPrompt,
    canStage,
    canSelect: Boolean(scope),
    clear,
    toggle,
    place,
    draw,
    discardable,
    discard,
    handMenu:
      game && !guidance
        ? {
            sort,
            byRank,
            clear: keys.length ? clear : null,
            reset: board.draftCompositions.length ? reset : null,
          }
        : null,
  };
}

export const BoardSelection = createContext<ReturnType<typeof useBoardSelection> | null>(null);
