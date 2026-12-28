import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { SpectatorNotice } from "./spectator-notice";
import { ClientOnly, getRouteApi } from "@tanstack/react-router";
import { toast } from "#/components/ui/toast";
import { EndGameProposalAlert } from "./end-game-proposal-alert";
import { ReadyButton } from "./ready-button";
import { GameLobbyView } from "#/game/lobby/lobby-view";
import { boardTurnState } from "#/game/board/board-state";
import { playersForResults } from "#/game/results/results-state";
import { isFinishedGame, type GameMode } from "@compositions/protocol";
import { useGameWebSocket } from "#/realtime/game-websocket-provider";
import { GameRouteLoadingScreen } from "./game-route-loading-screen";
import { isGameRouteSnapshotResolving } from "./game-route-view-state";
import { useGameSoundEvents } from "#/game/audio/game-sound-events";
import { playGameSound } from "#/game/audio/game-sounds";
import { useGameTitle } from "#/lib/page-title";
import { isCompleteRoomCode } from "#/lib/room-code";
import { m } from "#/paraglide/messages.js";
import { useRoundResultsTransition } from "#/game/results/use-round-results-transition";

// Visiting the menu or following an invite should not load the board or
// score animations. Prefetch the next screen while the group is dealing.
const loadBoard = () => import("#/game/board/board-view");
const GameBoardView = lazy(async () => ({ default: (await loadBoard()).GameBoardView }));
const GameResultsView = lazy(async () => ({
  default: (await import("#/game/results/results-view")).GameResultsView,
}));

const protectedHomeRoute = getRouteApi("/_protected/");

export function ProtectedHome() {
  const search = protectedHomeRoute.useSearch();
  const navigate = protectedHomeRoute.useNavigate();
  const {
    state,
    createRoom,
    dismissError,
    joinRoom,
    leaveRoom,
    startGame,
    setRematch,
    setGameMode,
    setHandOrder,
    setNextRoundReady,
    dismissCompletedGame,
    chooseDealing,
    sendEmote,
    sendFriendRequest,
    stopSpectating,
    drawFromDeck,
    drawFromDiscard,
    updateTurnDrafts,
    playTableAndDiscard,
    discardCard,
  } = useGameWebSocket(
    ({
      connectionStatus,
      sessionId,
      playerId,
      room,
      game,
      lastError,
      lastErrorCode,
      lastErrorId,
      completedGame,
      isSpectating,
    }) => ({
      connectionStatus,
      sessionId,
      playerId,
      room,
      game,
      lastError,
      lastErrorCode,
      lastErrorId,
      completedGame,
      isSpectating,
    }),
  );
  const autoJoinAttemptedRoomCodeRef = useRef<string | null>(null);
  const [roomCode, setRoomCode] = useState(search.room ?? "");
  const players = state.room?.players ?? [];
  const activePlayers = players.filter((player) => !player.forfeited);
  const currentPlayer = players.find((player) => player.playerId === state.playerId) ?? null;
  const phase = state.room?.phase ?? "lobby";
  const isLobbyPhase = !state.room || phase === "lobby";
  const isGameInProgress = phase === "in_progress";
  const onSendFriendRequest = currentPlayer?.isGuest ? undefined : sendFriendRequest;
  const isHost = currentPlayer?.isHost ?? false;
  const pendingDealChoice = state.room?.pendingDealChoice ?? null;
  const guestTable = players.some((player) => player.isGuest);
  const [pendingMode, setPendingMode] = useState<GameMode>();
  const canSelectMode =
    isHost && isLobbyPhase && !pendingDealChoice && state.connectionStatus === "connected";
  // The socket processes commands in order. A quick Start must use the
  // choice just sent, even before the room update comes back.
  if (
    pendingMode &&
    (!canSelectMode || guestTable || state.lastError || state.room?.gameMode === pendingMode)
  )
    setPendingMode(undefined);
  const selectedMode = guestTable ? "quick" : (pendingMode ?? state.room?.gameMode ?? "full");
  const rematchAction =
    state.room?.rematch && currentPlayer && !state.isSpectating && phase === "lobby" ? (
      <ReadyButton
        key={state.room.rematch.gameId}
        offer={state.room.rematch}
        playerId={state.playerId}
        total={players.length}
        connected={state.connectionStatus === "connected"}
        onReady={setRematch}
      />
    ) : null;
  const dealChooser =
    players.find((player) => player.playerId === pendingDealChoice?.chooserPlayerId) ?? null;
  const dealChoice = {
    pendingDealChoice,
    dealChooserName: dealChooser?.name ?? null,
    isDealChooser: pendingDealChoice?.chooserPlayerId === state.playerId,
  };
  const allPlayersConnected =
    activePlayers.length > 0 && activePlayers.every((player) => player.connected);
  const canCreateRoom = state.connectionStatus === "connected" && !state.room;
  const canJoinRoom =
    state.connectionStatus === "connected" && !state.room && isCompleteRoomCode(roomCode);
  const canLeaveRoom = Boolean(state.room) && phase === "lobby";
  const canStartGame =
    Boolean(state.room) &&
    isHost &&
    players.length >= 2 &&
    allPlayersConnected &&
    pendingDealChoice == null;
  const turnState = boardTurnState(state.game, state.playerId, isGameInProgress);
  const completedGame = state.completedGame;
  const isResultsPhase = phase === "round_over" || phase === "game_over";
  const currentResults =
    isResultsPhase && state.room && state.game && isFinishedGame(state.game)
      ? { room: state.room, game: state.game }
      : null;
  const results =
    currentResults ?? (completedGame && isFinishedGame(completedGame.game) ? completedGame : null);
  const boardGame = state.game ?? results?.game ?? null;
  const { collection, settleCollection } = useRoundResultsTransition(
    results?.game ?? null,
    boardGame,
    state.isSpectating,
  );
  const visibleRoundResults = collection ? null : results;
  const boardRoom = collection ? results?.room : state.room;
  const boardIsSpectating = collection?.isSpectating ?? state.isSpectating;
  const roundResultPlayers = playersForResults(visibleRoundResults?.room ?? null, state.room);
  const isBootstrappingConnection = isGameRouteSnapshotResolving(state);
  const currentPageTitle = isBootstrappingConnection
    ? m.loading()
    : visibleRoundResults
      ? m.results()
      : isLobbyPhase && !collection
        ? state.room
          ? m.lobby()
          : m.start()
        : m.board();
  const canAct =
    state.connectionStatus === "connected" && !state.isSpectating && !isBootstrappingConnection;
  useGameTitle(
    currentPageTitle,
    canAct && dealChoice.isDealChooser ? "deal" : canAct && turnState.isMyTurn ? "turn" : undefined,
  );
  useGameSoundEvents(state);
  useEffect(() => {
    if (pendingDealChoice) void loadBoard().catch(() => {});
  }, [pendingDealChoice]);

  useEffect(() => {
    if (
      state.connectionStatus !== "connected" ||
      state.room ||
      !search.room ||
      autoJoinAttemptedRoomCodeRef.current === search.room
    ) {
      return;
    }

    const inviteRoomCode = search.room;
    autoJoinAttemptedRoomCodeRef.current = inviteRoomCode;
    setRoomCode("");
    joinRoom(inviteRoomCode);
    void navigate({
      search: {},
      replace: true,
    });
  }, [joinRoom, navigate, search.room, state.connectionStatus, state.room]);

  useEffect(() => {
    if (search.room && state.room) {
      void navigate({
        search: {},
        replace: true,
      });
    }
  }, [navigate, search.room, state.room]);

  useEffect(() => {
    if (!state.lastError) {
      return;
    }

    toast.error(state.lastError);
    dismissError();
  }, [dismissError, state.lastError, state.lastErrorId]);

  function handleRoomCodeChange(nextRoomCode: string) {
    const normalizedRoomCode = nextRoomCode.trim().toUpperCase();

    if (normalizedRoomCode !== autoJoinAttemptedRoomCodeRef.current) {
      autoJoinAttemptedRoomCodeRef.current = null;
    }

    setRoomCode(normalizedRoomCode);
  }

  function handleLeaveRoom() {
    autoJoinAttemptedRoomCodeRef.current = null;
    setRoomCode("");
    leaveRoom();
  }

  async function handleDiscardCard(cardIndex: number, card: Parameters<typeof discardCard>[1]) {
    if (!turnState.canDiscard) {
      toast.error(m.draw_before_discarding());
      playGameSound("invalid-action");
      throw new Error("draw before discarding");
    }

    return discardCard(cardIndex, card);
  }

  if (isBootstrappingConnection) return <GameRouteLoadingScreen />;

  return (
    <ClientOnly fallback={<GameRouteLoadingScreen />}>
      <section className="mx-auto flex h-full min-h-0 w-full flex-1 flex-col gap-3 md:gap-4">
        <EndGameProposalAlert />
        {state.isSpectating ? <SpectatorNotice onStopSpectating={stopSpectating} /> : null}
        {visibleRoundResults ? (
          <div key="round-results" className="flex min-h-0 flex-1 overflow-auto">
            <Suspense fallback={<GameRouteLoadingScreen />}>
              <GameResultsView
                room={visibleRoundResults.room}
                game={visibleRoundResults.game}
                players={roundResultPlayers}
                playerId={state.playerId}
                dealChoice={dealChoice}
                onNextRoundReady={state.isSpectating ? undefined : setNextRoundReady}
                connected={state.connectionStatus === "connected"}
                rematchReadyPlayerIds={state.room?.rematch?.readyPlayerIds}
                onBackToLobby={dismissCompletedGame}
                rematchAction={rematchAction}
                onChooseDealing={chooseDealing}
                onSendEmote={sendEmote}
                onSendFriendRequest={onSendFriendRequest}
              />
            </Suspense>
          </div>
        ) : isLobbyPhase && !collection ? (
          <div key="lobby" className="flex min-h-0 flex-1 overflow-auto">
            <GameLobbyView
              room={state.room}
              game={state.game}
              completedGame={completedGame}
              players={players}
              roomCode={roomCode}
              roomActions={{
                canCreateRoom,
                canJoinRoom,
                canLeaveRoom,
                canStartGame,
                canSelectGameMode: canSelectMode && !pendingMode,
              }}
              dealChoice={dealChoice}
              onRoomCodeChange={handleRoomCodeChange}
              onCreateRoom={createRoom}
              onJoinRoom={joinRoom}
              gameMode={selectedMode}
              rematchAction={rematchAction}
              onGameModeChange={(mode) => {
                setPendingMode(mode);
                setGameMode(mode);
              }}
              onStartGame={() => startGame(selectedMode)}
              onChooseDealing={chooseDealing}
              onLeaveRoom={handleLeaveRoom}
              onSendEmote={sendEmote}
              currentPlayerId={state.playerId}
              onSendFriendRequest={onSendFriendRequest}
            />
          </div>
        ) : (
          <div key="game" className="flex min-h-0 flex-1 flex-col">
            <Suspense fallback={<GameRouteLoadingScreen />}>
              <GameBoardView
                game={boardGame}
                roomCode={boardRoom?.code ?? null}
                playerId={state.playerId}
                players={boardRoom?.players ?? []}
                spectatorCount={boardRoom?.spectatorCount ?? 0}
                viewerMode={boardIsSpectating ? "spectator" : "player"}
                turnState={turnState}
                onDiscardCard={handleDiscardCard}
                onDrawFromDeck={drawFromDeck}
                onDrawFromDiscard={drawFromDiscard}
                onSetHandOrder={boardIsSpectating ? undefined : setHandOrder}
                onUpdateTurnDrafts={updateTurnDrafts}
                onCollectionSettled={settleCollection}
                onPlayTableAndDiscard={playTableAndDiscard}
                onSendEmote={sendEmote}
                onSendFriendRequest={onSendFriendRequest}
              />
            </Suspense>
          </div>
        )}
      </section>
    </ClientOnly>
  );
}
