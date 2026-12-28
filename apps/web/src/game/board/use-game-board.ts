import { useEffect, useMemo, useRef, useState } from "react";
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

type DraftState = {
  scope: string | null;
  compositions: DraftComposition[];
  baselineOrder: string[] | null;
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
  previewing: boolean,
) {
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
  const [draft, setDraft] = useState<DraftState>({
    scope: null,
    compositions: [],
    baselineOrder: null,
  });
  // Consecutive input events can arrive before React commits the preview.
  const latest = useRef(draft);
  const [invalidDraft, setInvalidDraft] = useState<DraftState | null>(null);
  const nextId = useRef(0);

  const active = game?.activeCompositions ?? [];
  const scopedDrafts = draft.scope === scope ? draft.compositions : emptyDrafts;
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
  const validation = invalidDraft === draft && draft.scope === scope ? issues : undefined;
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
  const readyToDiscard = Boolean(
    issues &&
    !requiredKey &&
    !issues.invalidCompositionIds.size &&
    !issues.invalidEntryKeys.size &&
    (!table.showTotal ||
      (table.total != null &&
        table.total >= minimumOpeningPoints &&
        validateOpeningTablePlay(false, views).canSubmit)) &&
    availableHandEntries.length &&
    availableHandEntries.every((entry) => !entry.isVirtual),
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
    setInvalidDraft(null);
    const current = latest.current;
    if (
      current.scope !== scope ||
      current.compositions !== next.compositions ||
      current.baselineOrder !== next.baselineOrder
    ) {
      latest.current = next;
      setDraft(next);
    }
  }

  function updateDraft(
    apply: (current: DraftComposition[]) => DraftComposition[],
    preview = false,
  ) {
    const current = latest.current.scope === scope ? latest.current : null;
    const compositions = apply(current?.compositions ?? []);
    const baselineOrder =
      compositions.length || preview
        ? (current?.baselineOrder ?? (compositions.length ? handEntryOrder(hand) : null))
        : null;

    commitDraft({ scope, compositions, baselineOrder });
  }

  function resetDraft() {
    const current = latest.current;
    if (current.scope === scope && current.baselineOrder) orderHand(current.baselineOrder);
    commitDraft({ scope, compositions: [], baselineOrder: null });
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
    try {
      const result = await onPlayTableAndDiscard(
        buildTablePlayRequest(active, play),
        index,
        entry.card,
      );
      if (result?.ok !== false) return;
    } catch {
      // Keep the draft available for correction on server or transport errors.
    }
    draftSync.cancelSubmit();
    if (latest.current === submitted) {
      setInvalidDraft(submitted);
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
    validation,
  };
}
