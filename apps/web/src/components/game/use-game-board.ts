import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "#/components/ui/toast";
import { minimumOpeningPoints } from "@compositions/game";
import { boardTableState } from "./game-board-table-state";
import type {
  ActionResult,
  CardSnapshot,
  DraftCompositionSnapshot,
  GameSnapshot,
  TablePlayRequest,
  TurnDraftUpdateRequest,
} from "@compositions/protocol";
import { buildHandEntries, cardsEqual, type HandEntry } from "#/components/game/card";
import {
  type DraftComposition,
  type boardTurnState,
  applyHandEntryOrder,
  buildDraftCompositionSnapshot,
  buildTablePlayRequest,
  handEntryOrder,
  handIndexAfterSubmittedDrafts,
  moveHandEntry,
  removeHandKeyFromDrafts,
  resolveDraftViews,
  validateDraftedCompositions,
  validateOpeningTablePlay,
  visibleTurnActivity,
} from "#/components/game/game-board-view-state";
import {
  setPersistedHandOrder,
  usePersistedHandOrder,
} from "#/components/game/game-hand-order-store";
import { playGameSound } from "#/lib/game-sounds";
import { m } from "#/paraglide/messages.js";

export type GameBoardOptions = {
  game: GameSnapshot | null;
  roomCode: string | null;
  playerId: string;
  turnState: ReturnType<typeof boardTurnState>;
  onDiscardCard: (cardIndex: number, card: CardSnapshot) => Promise<ActionResult> | void;
  onDrawFromDeck: () => void;
  onDrawFromDiscard: () => void;
  onPlayTableAndDiscard: (
    play: TablePlayRequest,
    cardIndex: number,
    card: CardSnapshot,
  ) => Promise<ActionResult> | void;
  onUpdateTurnDrafts?: (update: TurnDraftUpdateRequest) => void;
  guidance?: {
    stage: "orientation" | "draw" | "compose" | "discard";
    targetRun?: readonly CardSnapshot[];
    onDrawSettled: () => void;
    onDrawDragStateChange: (isDragging: boolean) => void;
    onDraftStateChange: (state: {
      hasDraftedCompositions: boolean;
      canSubmitTablePlay: boolean;
      draftCompositions: DraftCompositionSnapshot[];
      isDraggingCard: boolean;
    }) => void;
  };
};

const emptyDrafts: DraftComposition[] = [];

type DraftState = {
  scope: string | null;
  compositions: DraftComposition[];
  baselineOrder: string[] | null;
};

function useBoardHand(rawHand: HandEntry[], scope: string | null, previewing: boolean) {
  const persistedOrder = usePersistedHandOrder(scope);
  const [local, setLocal] = useState<{ scope: string | null; order: string[] } | null>(null);
  const order = local?.scope === scope ? local.order : persistedOrder;
  const hand = useMemo(() => applyHandEntryOrder(rawHand, order), [rawHand, order]);

  // Hover changes are transient. Only write the settled order to storage.
  useEffect(() => {
    if (!previewing && local?.scope === scope) setPersistedHandOrder(scope, local.order);
  }, [scope, local, previewing]);

  function orderHand(next: string[]) {
    setLocal({ scope, order: next });
  }

  function moveCard(key: string, overKey: string) {
    const next = moveHandEntry(hand, key, overKey);
    if (next !== hand) orderHand(handEntryOrder(next));
  }

  return { hand, orderHand, moveCard };
}

function useDraftSync(
  scope: string | null,
  views: ReturnType<typeof resolveDraftViews>["draftedCompositionsView"],
  onUpdate: GameBoardOptions["onUpdateTurnDrafts"],
) {
  // The server can echo an otherwise identical snapshot. Compare just the wire
  // payload so echoes and hand reordering never trigger another draft update.
  const snapshots = scope && onUpdate ? views.map(buildDraftCompositionSnapshot) : null;
  const signature = snapshots && JSON.stringify(snapshots);
  const sync = useEffectEvent(() => {
    if (snapshots) onUpdate?.({ compositions: snapshots });
  });
  useEffect(() => {
    if (signature) sync();
  }, [scope, signature]);
}

export function useGameBoard(
  {
    game,
    roomCode,
    playerId,
    turnState,
    guidance,
    onUpdateTurnDrafts,
    onDiscardCard,
    onPlayTableAndDiscard,
  }: GameBoardOptions,
  previewing: boolean,
) {
  const handScope = roomCode && playerId ? `${roomCode}:${playerId}` : null;
  const rawHand = useMemo(() => buildHandEntries(game?.hand ?? []), [game?.hand]);
  const { hand, orderHand, moveCard } = useBoardHand(rawHand, handScope, previewing);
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
  const drawn = turnState.canDiscard && game?.turn.mustUseDiscardDraw ? rawHand.at(-1) : undefined;
  const requiredKey =
    drawn && !views.some(({ entries }) => entries.some(({ card }) => cardsEqual(card, drawn.card)))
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
  const isGuided = Boolean(guidance);
  useEffect(() => {
    if (turn && !isGuided) toast.info(m.your_turn(), { id: `your-turn:${turn}`, duration: 1_600 });
  }, [turn, isGuided]);
  useDraftSync(scope, views, onUpdateTurnDrafts);

  function commitDraft(next: DraftState, preview: boolean) {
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
    if (guidance) {
      const drafts = resolveDraftViews(active, next.compositions, rawHand).draftedCompositionsView;
      const hasOpened =
        game?.players.find((player) => player.playerId === playerId)?.hasOpened ?? false;
      guidance.onDraftStateChange({
        hasDraftedCompositions: drafts.length > 0,
        canSubmitTablePlay:
          turnState.canDiscard &&
          drafts.length > 0 &&
          validateOpeningTablePlay(hasOpened, drafts).canSubmit,
        draftCompositions: drafts.map(buildDraftCompositionSnapshot),
        isDraggingCard: preview,
      });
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

    commitDraft({ scope, compositions, baselineOrder }, preview);
  }

  function resetDraft() {
    const current = latest.current;
    if (current.scope === scope && current.baselineOrder) orderHand(current.baselineOrder);
    commitDraft({ scope, compositions: [], baselineOrder: null }, false);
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
        await onDiscardCard(entry.sourceIndex, entry.card);
      } catch {
        // The connection reports the rejected action to the player.
      }
      return;
    }
    const index = handIndexAfterSubmittedDrafts(rawHand, key, play);
    if (index === null) return;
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
    requiredKey,
    readyToDiscard,
    validation,
  };
}
