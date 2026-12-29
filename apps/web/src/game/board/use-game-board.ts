import { useEffect, useMemo, useRef, useState } from "react";
import { gameErrorMessage, isDraftError } from "#/realtime/game-error-messages";
import { toast } from "#/components/ui/toast";
import { inProgress, minimumOpeningPoints, cardsEqual } from "@compositions/game";
import { boardTableState } from "./table-state";
import { buildHandEntries } from "#/game/cards/card";
import { type DraftComposition, removeHandKeyFromDrafts } from "#/game/board/drafts/edit";
import {
  buildTablePlayRequest,
  handIndexAfterSubmittedDrafts,
  validateDraftedCompositions,
  validateOpeningTablePlay,
} from "#/game/board/drafts/submission";
import { handEntryOrder } from "./hand-order";
import { resolveDraftViews } from "#/game/board/drafts/views";
import { visibleTurnActivity, type GameBoardOptions } from "./board-state";
import { playGameSound } from "#/game/audio/game-sounds";
import { m } from "#/paraglide/messages.js";
import { useBoardHand } from "./use-board-hand";
import { useDraftSync } from "./use-draft-sync";

const emptyDrafts: DraftComposition[] = [];

type DraftSnapshot = {
  compositions: DraftComposition[];
  baselineOrder: string[] | null;
};

type HistoryEntry = DraftSnapshot & { order: string[] };
type DraftState = DraftSnapshot & {
  scope: string | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  preview?: DraftComposition[];
  rejection?: { fallback?: string };
};

const initialDraft: DraftState = {
  scope: null,
  compositions: emptyDrafts,
  baselineOrder: null,
  past: [],
  future: [],
};

export function useGameBoard(
  {
    game,
    roomCode,
    playerId,
    turnState,
    onUpdateTurnDrafts,
    onSetHandOrder,
    onDiscardCard,
    onPlayTableAndDiscard,
  }: GameBoardOptions,
  dragOrder?: string[],
) {
  const previewing = dragOrder !== undefined;
  const handScope = roomCode && playerId ? `${roomCode}:${playerId}` : null;
  const rawHand = useMemo(() => buildHandEntries(game?.hand ?? []), [game?.hand]);
  const { hand, orderHand, moveCard } = useBoardHand(
    rawHand,
    handScope,
    previewing,
    game?.phase === inProgress ? game.round : undefined,
    onSetHandOrder,
  );
  const turn = game && turnState.isMyTurn ? `${playerId}:${game.round}:${game.turn.number}` : null;
  const scope = turn ? `${roomCode}:${turn}` : null;
  const [draft, setDraft] = useState(initialDraft);
  // Consecutive input events can arrive before React commits the preview.
  const latest = useRef(draft);

  const nextId = useRef(0);

  const active = game?.activeCompositions ?? [];
  const scopedDrafts = draft.scope === scope ? (draft.preview ?? draft.compositions) : emptyDrafts;
  const {
    tableCompositions,
    virtualReclaimedJokers,
    draftCompositions,
    allEntryByKey,
    draftedCompositionsView: views,
  } = useMemo(
    () => resolveDraftViews(active, scopedDrafts, rawHand),
    [active, scopedDrafts, rawHand],
  );
  const staged = new Map<string, DraftComposition>();
  for (const composition of draftCompositions) {
    for (const key of composition.handKeys) staged.set(key, composition);
  }
  // Only the visible hand depends on local sorting. Table previews use the dealt order.
  const availableHandEntries = (
    virtualReclaimedJokers.length ? [...hand, ...virtualReclaimedJokers] : hand
  ).filter((entry) => !staged.has(entry.key));
  const sortableIds = availableHandEntries.map((entry) => entry.key);
  // Score one preview for both the table and the turn hint. Picking a card
  // or sorting the hand does not change the preview.
  const table = useMemo(
    () =>
      boardTableState(
        tableCompositions,
        views.filter((composition) => composition.tableIndex === null),
        visibleTurnActivity(game),
        !game?.players.find((player) => player.playerId === game.turn.playerId)?.hasOpened,
      ),
    [game, tableCompositions, views],
  );
  const issues = useMemo(
    () => (views.length && !previewing ? validateDraftedCompositions(active, views) : undefined),
    [active, views, previewing],
  );

  // A draw appends to the dealt hand, independent of the player's display
  // order. Either copy of the same card can satisfy the discard requirement.
  const drawn = turnState.canDiscard ? rawHand.at(-1) : undefined;
  const requiredKey =
    drawn &&
    game?.turn.mustUseDiscardDraw &&
    !views.some(({ entries }) => entries.some(({ card }) => cardsEqual(card, drawn.card)))
      ? drawn.key
      : undefined;
  // Hints never gate a game action. The server still adjudicates each play.
  const needsOwnGroup = table.showTotal && !validateOpeningTablePlay(false, views).canSubmit;
  const readyToDiscard = Boolean(
    issues &&
    !draft.rejection?.fallback &&
    !requiredKey &&
    !issues.invalidCompositionIds.size &&
    !issues.invalidEntryKeys.size &&
    (!table.showTotal ||
      (table.total != null && table.total >= minimumOpeningPoints && !needsOwnGroup)) &&
    availableHandEntries.some((entry) => !entry.isVirtual),
  );
  useEffect(() => {
    if (turn) toast.info(m.your_turn(), { id: `your-turn:${turn}`, duration: 1_600 });
  }, [turn]);
  const draftSync = useDraftSync(
    scope,
    Boolean(game?.turn.hasDrawn),
    previewing,
    views,
    onUpdateTurnDrafts,
  );

  function commitDraft(next: DraftState) {
    latest.current = next;
    setDraft(next);
  }

  function snapshot(current: DraftState, order = handEntryOrder(hand)): HistoryEntry {
    return { compositions: current.compositions, baselineOrder: current.baselineOrder, order };
  }

  function updateDraft(
    apply: (current: DraftComposition[]) => DraftComposition[],
    preview = false,
  ) {
    const current = latest.current.scope === scope ? latest.current : initialDraft;
    const compositions = apply(current.preview ?? current.compositions);
    // Hover slots are transient. A canceled gesture must preserve the redo stack.
    if (preview) {
      commitDraft({ ...current, scope, preview: compositions });
      return;
    }
    if (JSON.stringify(compositions) === JSON.stringify(current.compositions)) {
      if (current.preview) commitDraft({ ...current, preview: undefined });
      return;
    }
    const before = snapshot(current, dragOrder);
    commitDraft({
      scope,
      compositions,
      baselineOrder: compositions.length ? (current.baselineOrder ?? before.order) : null,
      past: [...current.past, before],
      future: [],
    });
  }

  function step(direction: "past" | "future") {
    const current = latest.current;
    const entry = current[direction].at(-1);
    if (!entry || current.scope !== scope || previewing) return;
    const opposite = direction === "past" ? "future" : "past";
    orderHand(entry.order);
    commitDraft({
      ...current,
      rejection: undefined,
      compositions: entry.compositions,
      baselineOrder: entry.baselineOrder,
      [direction]: current[direction].slice(0, -1),
      [opposite]: [...current[opposite], snapshot(current)],
    });
  }

  function resetDraft() {
    const current = latest.current;
    if (current.scope === scope && current.baselineOrder) orderHand(current.baselineOrder);
    updateDraft(() => []);
  }

  async function discard(key: string) {
    const entry = allEntryByKey.get(key);
    if (!entry) return;
    if (entry.isVirtual) {
      playGameSound("invalid-action");
      return;
    }
    // Crossing a draft on the way to the pile opens a preview gap. Remove
    // that occurrence before computing both the play and the discard index.
    draftSync.beginSubmit();
    const current = latest.current.scope === scope ? latest.current.compositions : emptyDrafts;
    const remaining = removeHandKeyFromDrafts(current, key);
    if (remaining !== current) updateDraft(() => remaining);
    const submitted = latest.current;
    const play =
      submitted === draft
        ? views
        : resolveDraftViews(active, remaining, rawHand).draftedCompositionsView;
    if (play.length === 0) {
      try {
        const result = await onDiscardCard(entry.sourceIndex, entry.card);
        if (result?.ok !== false) return;
      } catch {
        // The connection reports the rejected action to the player.
      }
      draftSync.cancelSubmit();
      return;
    }
    const index = handIndexAfterSubmittedDrafts(rawHand, key, play);
    if (index === null) {
      draftSync.cancelSubmit();
      return;
    }
    let fallback;
    try {
      const result = await onPlayTableAndDiscard(
        buildTablePlayRequest(active, play),
        index,
        entry.card,
      );
      if (result?.ok !== false) return;
    } catch (error) {
      if (error instanceof Error && isDraftError(error.message))
        fallback = gameErrorMessage(error.message);
    }
    draftSync.cancelSubmit();
    if (latest.current === submitted) {
      commitDraft({ ...submitted, rejection: { fallback } });
      playGameSound("invalid-action");
    }
  }

  return {
    scope,
    hand,
    moveCard,
    orderHand,
    allEntryByKey,
    staged,
    draftCompositions,
    updateDraft,
    resetDraft,
    discard,
    newDraftId: () => `draft-${nextId.current++}`,
    availableHandEntries,
    sortableIds,
    table,
    drawnKey: drawn?.key,
    requiredKey,
    readyToDiscard,
    validation: draft.rejection && issues ? { ...issues, ...draft.rejection } : undefined,
    needsOwnGroup,
    undo: draft.scope === scope && draft.past.length ? () => step("past") : null,
    redo: draft.scope === scope && draft.future.length ? () => step("future") : null,
  };
}
