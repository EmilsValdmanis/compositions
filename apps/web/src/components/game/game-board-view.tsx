import { useRef } from "react";
import { m } from "#/paraglide/messages.js";
import type { GameSnapshot, PlayerSnapshot, SocialState } from "@compositions/protocol";
import { BoardDrag, BoardDragHelp } from "#/components/game/board-dnd";
import type { GameBoardOptions } from "#/components/game/use-game-board";
import { useGameBoardInput } from "#/components/game/use-game-board-input";
import { BoardSelection } from "./use-board-selection";
import { GameBoardHand } from "#/components/game/game-board-hand";
import { GameBoardPiles } from "#/components/game/game-board-piles";
import { GameBoardPlayers } from "#/components/game/game-board-players";
import { GameBoardTable } from "#/components/game/game-board-table";
import { GameCard } from "#/components/game/game-card";
import { CardTransferAnimation } from "#/components/game/card-transfer-animation";
import { CompletedCompositionAnimation } from "#/components/game/completed-composition-animation";

type GameBoardViewProps = GameBoardOptions & {
  players: PlayerSnapshot[];
  spectatorCount?: number;
  viewerMode?: "player" | "spectator";
  onCollectionSettled?: (game: GameSnapshot) => void;
  onSendEmote: (emoji: string) => void;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
};

export function GameBoardView(props: GameBoardViewProps) {
  const {
    game,
    playerId,
    players,
    spectatorCount,
    viewerMode,
    turnState,
    guidance,
    onSendEmote,
    social,
    onSendFriendRequest,
    onCollectionSettled,
  } = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const { board, selection, input, active, overlay, revealedHandKey } = useGameBoardInput(
    props,
    boardRef,
  );
  const isSpectating = viewerMode === "spectator";
  const hasDrafts = board.draftCompositions.length > 0;

  const { table } = board;
  const tableCount = table.compositions.length;
  const draftCount = table.newCompositions.length + table.stagedNewDrafts.length;
  const spread =
    !guidance &&
    tableCount > 0 &&
    tableCount <= 2 &&
    !hasDrafts &&
    !table.activity?.draftCompositions?.length &&
    table.compositions.every((row) => row.snapshot.cards.length <= 6);
  return (
    <BoardDrag value={active}>
      <span className="sr-only" id={input.instructions}>
        {m.board_keyboard()}
      </span>
      <span className="sr-only" role="status">
        {input.announcement}
      </span>
      <BoardDragHelp value={input.instructions}>
        <BoardSelection value={isSpectating ? null : selection}>
          <div ref={boardRef} className="board-frame">
            <div
              className="board-grid"
              data-opening={(!tableCount && !draftCount && !guidance) || undefined}
              data-spread={spread || undefined}
              data-busy={tableCount + draftCount > 3 || undefined}
              data-staging={draftCount > 0 || undefined}
              data-spectating={isSpectating || undefined}
              data-guided={guidance?.stage}
            >
              <div className="board-players">
                <GameBoardPlayers
                  players={players}
                  game={game}
                  stagedCardCount={table.stagedCardCount}
                  spectatorCount={spectatorCount}
                  canSendEmote={!isSpectating}
                  onSendEmote={onSendEmote}
                  currentPlayerId={playerId}
                  social={social}
                  onSendFriendRequest={onSendFriendRequest}
                />
              </div>

              <div
                data-slot="game-board-table-region"
                className="board-table relative min-h-0 min-w-0"
              >
                <GameBoardTable
                  table={table}
                  players={players}
                  canCompose={turnState.canDiscard}
                  viewerPlayerId={playerId}
                  openingTurn={turnState.isMyTurn && table.showTotal}
                  invalidCompositionIds={board.validation?.invalidCompositionIds}
                  invalidEntryKeys={board.validation?.invalidEntryKeys}
                  showNewCompositionDropCue={guidance?.stage === "compose"}
                />
              </div>

              <div className="board-piles min-w-0">
                <GameBoardPiles
                  drawPileCount={game?.drawPileCount ?? 0}
                  discardPileCount={game?.discardPile.length ?? 0}
                  topDiscardCard={game?.discardPile[0] ?? null}
                  canDrawDeck={turnState.canDrawDeck}
                  canDrawDiscard={turnState.canDrawDiscard}
                  canDiscard={turnState.canDiscard}
                />
              </div>

              {!isSpectating ? (
                <div className="board-hand">
                  <span className="sr-only" role="status">
                    {turnState.canDiscard
                      ? selection.selected.length
                        ? m.board_cards_selected({ count: selection.selected.length })
                        : selection.turnPrompt()
                      : null}
                  </span>
                  <GameBoardHand
                    hasGame={Boolean(game)}
                    hasDraftedCompositions={hasDrafts}
                    availableHandEntries={board.availableHandEntries}
                    revealedHandKey={revealedHandKey}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </BoardSelection>
      </BoardDragHelp>
      <CardTransferAnimation
        pendingTap={selection.pendingTap}
        boardRef={boardRef}
        game={game}
        viewerPlayerId={playerId}
      />
      <CompletedCompositionAnimation
        boardRef={boardRef}
        game={game}
        viewerPlayerId={playerId}
        onSettled={onCollectionSettled}
      />
      <div
        className="drag-layer pointer-events-none fixed top-0 left-0 z-50"
        ref={input.layer}
        aria-hidden="true"
      >
        {overlay ? (
          <div className="card-in-flight" aria-hidden="true">
            <GameCard card={overlay.card} faceDown={overlay.faceDown} size="hand" />
          </div>
        ) : null}
      </div>
    </BoardDrag>
  );
}
