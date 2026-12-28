import type {
  GameSnapshot,
  TurnActivitySnapshot,
  ActionResult,
  CardSnapshot,
  TablePlayRequest,
  TurnDraftUpdateRequest,
} from "@compositions/protocol";

export function boardTurnState(game: GameSnapshot | null, playerId: string, enabled = true) {
  const isMyTurn = enabled && game?.turn.playerId === playerId;
  const canDraw = isMyTurn && !game.turn.hasDrawn;
  return {
    isMyTurn,
    canDrawDeck: canDraw && !game.turn.mustUseDiscardDraw && game.drawPileCount > 0,
    canDrawDiscard: canDraw && game.discardPile.length > 0,
    canDiscard: isMyTurn && game.turn.hasDrawn,
  };
}

// A submitted play replaces the preview. Only label new rows that arrived before
// the submission activity, relative to the table at the start of the turn.
export function visibleTurnActivity(game: GameSnapshot | null): TurnActivitySnapshot | undefined {
  const activity = game?.turnActivity;
  if (!activity || activity.compositionActivities?.length) return undefined;
  const baseline = activity.baselineCompositions;
  if (!baseline || baseline.length >= game.activeCompositions.length) return activity;

  return {
    ...activity,
    compositionActivities: game.activeCompositions.slice(baseline.length).map((_, index) => ({
      tableIndex: baseline.length + index,
      kind: "new_composition",
    })),
  };
}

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
