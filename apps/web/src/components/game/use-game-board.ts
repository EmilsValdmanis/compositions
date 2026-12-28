import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "#/components/ui/toast";
import { inProgress, minimumOpeningPoints } from "@compositions/game";
import { boardTableState } from "./game-board-table-state";
import type {
  ActionResult,
  CardSnapshot,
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
import { useOptionalGameConnected } from "#/components/game-websocket-provider";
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
  onUpdateTurnDrafts?: (update: TurnDraftUpdateRequest) => string | void;
  onSetHandOrder?: (round: number, order: string[]) => void;
};

const emptyDrafts: DraftComposition[] = [];

type DraftState = {
  scope: string | null;
  compositions: DraftComposition[];
  baselineOrder: string[] | null;
};

function useBoardHand(
  rawHand: HandEntry[],
  scope: string | null,
  previewing: boolean,
  round: number | undefined,
  onSetHandOrder: GameBoardOptions["onSetHandOrder"],
) {
  const persistedOrder = usePersistedHandOrder(scope);
  const [local, setLocal] = useState<{ scope: string | null; order: string[] } | null>(null);
  const order = local?.scope === scope ? local.order : persistedOrder;
  const hand = useMemo(() => applyHandEntryOrder(rawHand, order), [rawHand, order]);

  const connected = useOptionalGameConnected();
  const lastSent = useRef<string | null>(null);
  // Hover changes are transient. Only sync the settled preference. It is
  // applied to the cards still held at reveal, never to the live hand.
  useEffect(() => {
    if (!connected || !scope || !round || !onSetHandOrder) lastSent.current = null;
    if (previewing || !scope || !round) return;
    if (order.length) setPersistedHandOrder(scope, order);
    if (!connected || !onSetHandOrder) return;
    const signature = JSON.stringify([scope, round, order]);
    if (signature === lastSent.current) return;
    // An empty preference restores dealt order when changing devices.
    onSetHandOrder(round, order);
    lastSent.current = signature;
  }, [scope, order, previewing, round, connected, onSetHandOrder]);

  function orderHand(next: string[]) {
    setLocal({ scope, order: next });
  }

  function moveCard(key: string, overKey: string) {
    const next = moveHandEntry(hand, key, overKey);
    if (next !== hand) orderHand(handEntryOrder(next));
  }

  return { hand, orderHand, moveCard };
}

const DRAFT_SYNC_DEBOUNCE_MS = 120;

function useDraftSync(
  scope: string | null,
  hasDrawn: boolean,
  previewing: boolean,
  views: ReturnType<typeof resolveDraftViews>["draftedCompositionsView"],
  onUpdate: GameBoardOptions["onUpdateTurnDrafts"],
) {
  // The server can echo an otherwise identical snapshot. Compare just the wire
  // payload so echoes and hand reordering never trigger another draft update.
  const connected = useOptionalGameConnected();
  const hasUpdate = Boolean(onUpdate);
  const snapshots =
    scope && hasUpdate && connected && !previewing
      ? views.map(buildDraftCompositionSnapshot)
      : null;
  const signature = snapshots ? JSON.stringify(snapshots) : null;
  const lastSent = useRef<{
    scope: string | null;
    signature: string | null;
    startedFresh: boolean;
  }>({
    scope: null,
    signature: null,
    startedFresh: false,
  });
  const suppressed = useRef<{ scope: string | null; active: boolean }>({
    scope: null,
    active: false,
  });
  const [syncVersion, setSyncVersion] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  function cancelPending() {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
  }

  const sync = useEffectEvent(() => {
    return snapshots ? onUpdate?.({ compositions: snapshots }) : "unavailable";
  });

  useEffect(() => {
    if (lastSent.current.scope !== scope) {
      cancelPending();
      // A turn observed before drawing starts with no server draft. A board
      // mounted mid-turn (already drawn) may need a single clear if a prior
      // draft survived navigation or reconnect.
      lastSent.current = { scope, signature: null, startedFresh: !hasDrawn };
      suppressed.current = { scope, active: false };
    }
    if (!connected) {
      cancelPending();
      // After a disconnect, the server may have missed the latest local draft
      // or still hold a previous one. Force resynchronization once reconnected.
      if (scope) lastSent.current = { scope, signature: null, startedFresh: false };
      return;
    }
    if (!scope || !hasUpdate || previewing || signature === null) {
      cancelPending();
      return;
    }
    if (suppressed.current.scope === scope && suppressed.current.active) {
      cancelPending();
      return;
    }
    if (signature === lastSent.current.signature) {
      cancelPending();
      return;
    }
    if (
      signature === "[]" &&
      lastSent.current.signature === null &&
      lastSent.current.startedFresh
    ) {
      cancelPending();
      return;
    }
    cancelPending();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (suppressed.current.scope === scope && suppressed.current.active) return;
      if (sync()) return;
      lastSent.current = { ...lastSent.current, scope, signature };
    }, DRAFT_SYNC_DEBOUNCE_MS);
    return cancelPending;
  }, [scope, hasDrawn, connected, previewing, signature, hasUpdate, syncVersion]);

  useEffect(() => cancelPending, []);

  return {
    beginSubmit() {
      cancelPending();
      suppressed.current = { scope, active: true };
    },
    cancelSubmit() {
      if (suppressed.current.scope === scope && suppressed.current.active) {
        suppressed.current.active = false;
        setSyncVersion((version) => version + 1);
      }
    },
  };
}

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
