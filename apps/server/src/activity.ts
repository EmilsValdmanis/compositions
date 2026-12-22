import {
  ClientError,
  type CompositionActivitySnapshot,
  type TablePlayRequest,
  type TurnActivitySnapshot,
  type TurnDraftUpdateRequest,
} from "@compositions/protocol";
import { inProgress, type State } from "@compositions/game";
import type { Match } from "./room";

export function baseline(game: State, playerId: string): TurnActivitySnapshot {
  return {
    playerId,
    round: game.round,
    turnNumber: game.turn.number,
    baselineCompositions: game.activeCompositions,
  };
}

export function preview(
  { game, activity }: Match,
  playerId: string,
  { compositions }: TurnDraftUpdateRequest,
) {
  if (game.phase !== inProgress) throw new ClientError("game_not_in_progress");
  if (game.players[game.turn.playerIndex]!.id !== playerId) throw new ClientError("not_your_turn");
  for (const { id, cardPlacements, cards } of compositions) {
    if (!id.trim() || (cardPlacements?.length && cardPlacements.length !== cards.length))
      throw new ClientError("invalid_draft");
  }
  return { ...(activity ?? baseline(game, playerId)), draftCompositions: compositions };
}

// Preserve the baseline from the draw and merge highlights across separate
// submissions in one turn. The acting player keeps their local draft.
export function submitted(
  game: State,
  activity: TurnActivitySnapshot,
  { compositions, additions, reclaims }: TablePlayRequest,
): TurnActivitySnapshot {
  const { playerId } = activity;
  const updates = new Map<number, CompositionActivitySnapshot>();
  for (const item of activity.compositionActivities ?? [])
    updates.set(item.tableIndex, { ...item, cardActivities: { ...item.cardActivities } });
  function mark(tableIndex: number, index: number, kind: string) {
    const value = updates.get(tableIndex) ?? { tableIndex, cardActivities: {} };
    value.cardActivities ??= {};
    value.cardActivities[index] = { kind, playerId };
    updates.set(tableIndex, value);
  }
  const start = game.activeCompositions.length - compositions.length;
  const groups = compositions.map((_, i) => {
    const tableIndex = start + i;
    const { cards } = game.activeCompositions[tableIndex]!;
    updates.set(tableIndex, { tableIndex, playerId, kind: "new_composition" });
    for (let n = 0; n < cards.length; n++) mark(tableIndex, n, "new");
    return { id: "submitted-new-" + i, cards };
  });
  const extra = additions.map(({ compositionIndex: tableIndex, insertIndex, cards }) => {
    for (let n = 0; n < cards.length; n++) mark(tableIndex, (insertIndex ?? 0) + n, "addition");
    return { id: "submitted-table-" + tableIndex, tableIndex, insertIndex, cards };
  });
  for (const { compositionIndex, jokerIndex } of reclaims)
    mark(compositionIndex, jokerIndex, "joker_reclaim");
  return {
    ...activity,
    draftCompositions: [...groups, ...extra],
    compositionActivities: [...updates.values()],
  };
}
