import { useRef } from "react";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import type { GameSnapshot, PlayerSnapshot, SocialState } from "@compositions/protocol";
import { overlayModifiers } from "#/components/game/board-dnd";
import type { GameBoardOptions } from "#/components/game/use-game-board";
import { useGameBoardInput } from "#/components/game/use-game-board-input";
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
  const { board, input, overlay, revealedHandKey } = useGameBoardInput(props);
  const isSpectating = viewerMode === "spectator";
  const hasDrafts = board.draftCompositions.length > 0;

  return (
    <DndContext {...input}>
      <div ref={boardRef} className="board-grid grid min-h-0 min-w-0 flex-1 gap-2 p-1 xl:gap-4">
        <div className="board-players min-w-0 xl:flex xl:min-h-0">
          <GameBoardPlayers
            players={players}
            game={game}
            spectatorCount={spectatorCount}
            canSendEmote={!isSpectating}
            hasDraftedCompositions={hasDrafts}
            compactOnMobile
            onResetDraftCompositions={board.resetDraft}
            onSendEmote={onSendEmote}
            currentPlayerId={playerId}
            social={social}
            onSendFriendRequest={onSendFriendRequest}
          />
        </div>

        <div data-slot="game-board-table-region" className="board-table relative min-h-0 min-w-0">
          <GameBoardTable
            tableCompositions={board.tableCompositions}
            newCompositions={board.newCompositions}
            players={players}
            turnActivity={board.turnActivity}
            canCompose={turnState.canDiscard}
            viewerPlayerId={playerId}
            showDraftTotal={board.showDraftTotal}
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

        <div className="board-hand grid min-w-0">
          <GameBoardHand
            hasGame={Boolean(game)}
            isSpectating={isSpectating}
            hasDraftedCompositions={hasDrafts}
            availableHandEntries={board.availableHandEntries}
            sortableIds={board.sortableIds}
            revealedHandKey={revealedHandKey}
          />
        </div>
      </div>
      <CardTransferAnimation boardRef={boardRef} game={game} viewerPlayerId={playerId} />
      <CompletedCompositionAnimation
        boardRef={boardRef}
        game={game}
        viewerPlayerId={playerId}
        onSettled={onCollectionSettled}
      />
      <DragOverlay dropAnimation={null} modifiers={overlayModifiers}>
        {overlay ? (
          <GameCard
            card={overlay.card}
            faceDown={overlay.faceDown}
            size="hand"
            className="rotate-3 opacity-75 shadow-xl ring-1 ring-foreground/10"
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
