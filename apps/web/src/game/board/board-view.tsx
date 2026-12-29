import { useRef } from "react";
import { m } from "#/paraglide/messages.js";
import type { GameSnapshot, PlayerSnapshot, SocialState } from "@compositions/protocol";
import { BoardDrag, BoardDragHelp } from "#/game/board/drag/drag-store";
import type { GameBoardOptions } from "./board-state";
import { useGameBoardInput } from "./use-game-board-input";
import { BoardSelection } from "./selection-context";
import { cn } from "#/lib/utils";
import { GameBoardHand } from "./hand";
import { GameBoardPiles } from "./piles";
import { GameBoardPlayers } from "#/game/players/game-board-players";
import { GameBoardTable } from "./table";
import { GameCard } from "#/game/cards/game-card";
import { CardTransferAnimation } from "#/game/board/motion/card-transfer-animation";
import { CompletedCompositionAnimation } from "#/game/board/motion/completed-composition-animation";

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
    onSendEmote,
    social,
    onSendFriendRequest,
    onCollectionSettled,
  } = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const { board, selection, input, dragStore, overlay, revealedHandKey } = useGameBoardInput(
    props,
    boardRef,
  );
  const isSpectating = viewerMode === "spectator";
  const hasDrafts = board.draftCompositions.length > 0;

  const { table } = board;
  const prompt = turnState.canDiscard ? selection.turnPrompt() : null;

  const tableCount = table.compositions.length;
  const draftCount = table.newCompositions.length + table.stagedNewDrafts.length;
  const spread =
    tableCount > 0 &&
    tableCount <= 2 &&
    !hasDrafts &&
    !table.activity?.draftCompositions?.length &&
    table.compositions.every((row) => row.snapshot.cards.length <= 6);
  return (
    <BoardDrag value={dragStore}>
      <span className="sr-only" id={input.instructions}>
        {m.board_keyboard()}
      </span>
      <span className="sr-only" role="status">
        {input.announcement}
      </span>
      <BoardDragHelp value={input.instructions}>
        <BoardSelection value={isSpectating ? null : selection}>
          <div
            ref={boardRef}
            className="board-frame @container-size/board min-h-0 w-full min-w-0 flex-1"
          >
            <div
              className="board-grid grid h-full content-stretch gap-y-(--surface-gap)"
              data-opening={(!tableCount && !draftCount) || undefined}
              data-spread={spread || undefined}
              data-busy={tableCount + draftCount > 3 || undefined}
              data-staging={draftCount > 0 || undefined}
              data-spectating={isSpectating || undefined}
            >
              <div className="board-players min-w-0 px-0.5 pt-1.5 pb-1 [grid-area:players] @max-[45rem]/board:px-seats">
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
                className="relative min-h-0 min-w-0 [grid-area:table]"
              >
                <GameBoardTable
                  table={table}
                  readyToDiscard={board.readyToDiscard}
                  players={players}
                  canCompose={turnState.canDiscard}
                  viewerPlayerId={playerId}
                  openingTurn={turnState.isMyTurn && table.showTotal}
                  invalidCompositionIds={board.validation?.invalidCompositionIds}
                  invalidEntryKeys={board.validation?.invalidEntryKeys}
                />
              </div>

              <div className="board-piles min-w-0 place-self-center [grid-area:piles]">
                <GameBoardPiles
                  game={game}
                  canDrawDeck={turnState.canDrawDeck}
                  canDrawDiscard={turnState.canDrawDiscard}
                  canDiscard={turnState.canDiscard}
                />
              </div>

              {!isSpectating ? (
                <div className="min-w-0 [grid-area:hand]">
                  <div
                    role="status"
                    className={cn(
                      prompt
                        ? "mx-auto w-fit max-w-full rounded-chip px-2.5 py-0.5 text-center text-xs font-bold shadow-tide"
                        : "sr-only",
                      overlay && "invisible",
                      board.validation?.message
                        ? "bg-draft-short text-draft-short-foreground"
                        : "bg-card text-brand",
                    )}
                  >
                    {turnState.canDiscard && (prompt ?? m.board_select())}
                    {selection.selected.length ? (
                      <span className="sr-only">
                        {m.board_cards_selected({ count: selection.selected.length })}
                      </span>
                    ) : null}
                  </div>
                  <GameBoardHand
                    hasGame={Boolean(game)}
                    dealIn={game?.turn.number === 1 && !game.turn.hasDrawn}
                    drawnKey={board.drawnKey}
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
          <div className="card-in-flight @container rotate-3 opacity-68" aria-hidden="true">
            <GameCard card={overlay.card} faceDown={overlay.faceDown} size="hand" />
          </div>
        ) : null}
      </div>
    </BoardDrag>
  );
}
