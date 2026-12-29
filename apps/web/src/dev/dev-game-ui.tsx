import { ReadyButton } from "#/game/ready-button";
import { draftCompositionPointTotal, minimumOpeningPoints } from "@compositions/game";
import { FACE_DOWN_CARD } from "#/game/cards/card";
import { useEffect, useRef, useState } from "react";
import { initialLobbyState } from "#/realtime/game-lobby-state";
import { useGameTitle } from "#/lib/page-title";
import { useGameSoundEvents } from "#/game/audio/game-sound-events";
import { SpectatorNotice } from "#/game/spectator-notice";
import { GameBoardView } from "#/game/board/board-view";
import { GameCard } from "#/game/cards/game-card";
import { DealChoicePanel } from "#/game/deal/deal-choice-panel";
import { GameLobbyView } from "#/game/lobby/lobby-view";
import { GameResultsView } from "#/game/results/results-view";
import { boardTurnState } from "#/game/board/board-state";
import { mockScenarios } from "./mock-game-scenarios";
import { Button } from "#/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import type {
  ActionResult,
  CardSnapshot,
  GameMode,
  GameSnapshot,
  RoomSnapshot,
  PlayerSnapshot,
  TablePlayRequest,
} from "@compositions/protocol";
import { m } from "#/paraglide/messages.js";
import {
  previewGameId,
  type DevViewMode,
  type DevResultsMode,
  cloneGame,
  cloneRoom,
  revealLeftoverHands,
  drawFromDeck,
  drawFromDiscard,
  discardFromHand,
  applyTablePlay,
  type DevPreview,
  previewGame,
} from "./preview-game";

const deckRanks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1] as const;
const deckSuits = [3, 0, 2, 1] as const;

function CardDeckGallery() {
  return (
    <div className="@container overflow-auto p-3 md:p-5">
      <div className="mx-auto flex w-fit flex-col gap-3 [--table-card-width:min(4.5rem,(100cqw_-_2.25rem)/7)] @3xl:[--table-card-width:min(4.5rem,(100cqw_-_6rem)/13)]">
        {deckSuits.map((suit) => (
          <div key={suit} className="grid grid-cols-7 gap-1.5 @3xl:grid-cols-13 @3xl:gap-2">
            {deckRanks.map((rank) => (
              <GameCard key={`${rank}-${suit}`} card={{ rank, suit }} />
            ))}
          </div>
        ))}
        <div className="order-first mx-auto flex gap-2 @3xl:order-last @3xl:mx-0">
          <GameCard card={{ isJoker: true }} />
          <GameCard card={{ isJoker: true }} />
          <GameCard card={FACE_DOWN_CARD} faceDown />
        </div>
      </div>
    </div>
  );
}

export function DevGameUi({ preview }: { preview?: DevPreview } = {}) {
  const scenario =
    preview === "watch" || preview === "spectate"
      ? mockScenarios.otherPlayerTurn
      : mockScenarios.showcase;
  const [gameMode, setGameMode] = useState<GameMode>("full");
  const [gameOverride, setGameOverride] = useState<GameSnapshot | null>(null);
  const [viewMode, setViewMode] = useState<DevViewMode>(
    preview === "lobby" || preview === "member"
      ? "start"
      : preview === "winner"
        ? "results"
        : preview === "start" || preview === "results" || preview === "deal" || preview === "cards"
          ? preview
          : "board",
  );
  const [resultsMode, setResultsMode] = useState<DevResultsMode>(
    preview === "winner" ? "game" : "round",
  );
  const [dealingNextRound, setDealingNextRound] = useState(false);
  const [resultsReplayKey, setResultsReplayKey] = useState(0);
  const [boardReplayKey, setBoardReplayKey] = useState(0);
  const [rematchReady, setRematchReady] = useState(false);
  const [lobbyRoom, setLobbyRoom] = useState<RoomSnapshot | null>(() =>
    (preview === "lobby" || preview === "member") && scenario
      ? {
          ...cloneRoom(scenario.room),
          phase: "lobby",
          code: "SKY82M",
          pendingDealChoice: undefined,
        }
      : null,
  );
  const [lobbyRoomCode, setLobbyRoomCode] = useState("");
  const completedDiscardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [emote, setEmote] = useState<PlayerSnapshot["activeEmote"]>();
  function previewEmote(emoji: string) {
    setEmote({
      id: Date.now().toString(),
      emoji,
      expiresAt: new Date(Date.now() + 4_000).toISOString(),
    });
  }
  useEffect(() => {
    if (!emote) return;
    const timeout = setTimeout(() => setEmote(undefined), 4_000);
    return () => clearTimeout(timeout);
  }, [emote]);

  const players =
    scenario?.players.map((player) =>
      emote && player.playerId === scenario.controlledPlayerId
        ? { ...player, activeEmote: emote }
        : player,
    ) ?? [];
  if (preview === "lobby" && players[1])
    players[1] = { ...players[1], userId: undefined, isGuest: true };
  if (preview === "recycle" && players[2])
    players[2] = { ...players[2], forfeited: true, connected: false };
  if (viewMode === "results" && players[3]) players[3] = { ...players[3], connected: true };
  const room = scenario ? cloneRoom(scenario.room) : null;
  const rawGame = gameOverride
    ? cloneGame(gameOverride)
    : scenario
      ? previewGame(scenario.game, preview)
      : null;
  if (rawGame && scenario && preview !== "spectate") {
    const viewer = rawGame.players.find(
      (player) => player.playerId === scenario.controlledPlayerId,
    );
    if (viewer) viewer.handCount = rawGame.hand.length;
  }
  const game = rawGame;
  const resultsGame = rawGame
    ? {
        ...revealLeftoverHands(rawGame, resultsMode === "game"),
        phase: resultsMode === "game" ? 3 : 2,
        roundWinnerIndex: 0,
      }
    : null;

  const resolvedPerspectiveId =
    (preview === "member" ? players[1]?.playerId : scenario?.controlledPlayerId) ?? "";
  const readyPlayerIds = players
    .filter(
      (p) =>
        p.seat === 1 ||
        (resultsMode === "round" && (p.seat === 2 || (!preview && p.seat === 3))) ||
        (rematchReady && p.playerId === resolvedPerspectiveId),
    )
    .map((p) => p.playerId);
  const rematch = {
    gameId: previewGameId,
    gameMode: "full" as const,
    dealerIndex: 1,
    readyPlayerIds,
  };

  const resultsRoom: RoomSnapshot | null = room
    ? {
        ...room,
        phase: resultsMode === "game" ? "game_over" : "round_over",
        nextRound:
          resultsMode === "round" && resultsGame && !dealingNextRound
            ? { gameId: previewGameId, round: resultsGame.round, readyPlayerIds }
            : undefined,
        pendingDealChoice: undefined,
      }
    : null;

  useGameTitle(
    m.dev_ui(),
    viewMode === "deal" || (viewMode === "results" && dealingNextRound)
      ? "deal"
      : viewMode === "board" &&
          preview !== "spectate" &&
          game?.turn.playerId === resolvedPerspectiveId
        ? "turn"
        : undefined,
  );
  useGameSoundEvents({
    ...initialLobbyState(),
    playerId: resolvedPerspectiveId,
    room: viewMode === "results" ? resultsRoom : viewMode === "board" ? room : lobbyRoom,
    game: viewMode === "results" ? resultsGame : viewMode === "board" ? game : null,
  });

  function updateGame(updater: (current: GameSnapshot) => GameSnapshot) {
    setGameOverride((current) => {
      const baseGame = current
        ? cloneGame(current)
        : scenario
          ? previewGame(scenario.game, preview)
          : null;
      return baseGame ? updater(baseGame) : null;
    });
  }

  useEffect(
    () => () => {
      if (completedDiscardTimerRef.current) clearTimeout(completedDiscardTimerRef.current);
    },
    [],
  );

  if (!import.meta.env.DEV || !scenario || !game || !room) {
    return null;
  }

  const rematchAction =
    preview === "winner" ? (
      <ReadyButton
        offer={rematch}
        playerId={resolvedPerspectiveId}
        connected
        total={players.length}
        onReady={async (_, next) => setRematchReady(next)}
      />
    ) : null;

  async function handleDiscardCard(cardIndex: number, card: CardSnapshot) {
    updateGame((current) => discardFromHand(current, cardIndex, card));

    return {
      action: "discard",
      playerId: resolvedPerspectiveId,
      ok: true,
    } satisfies ActionResult;
  }

  async function handlePlayTableAndDiscard(
    play: TablePlayRequest,
    cardIndex: number,
    card: CardSnapshot,
  ) {
    if (
      !game?.players[game.turn.playerIndex]?.hasOpened &&
      play.compositions.reduce(
        (total, group) => total + (draftCompositionPointTotal(group.cards) ?? 0),
        0,
      ) < minimumOpeningPoints
    )
      return { action: "play_and_discard", playerId: resolvedPerspectiveId, ok: false };
    const played = game && applyTablePlay(game, play);
    if (!played) return { action: "play_and_discard", playerId: resolvedPerspectiveId, ok: false };
    setGameOverride(discardFromHand(played, cardIndex, card));

    return {
      action: "play_and_discard",
      playerId: resolvedPerspectiveId,
      ok: true,
    } satisfies ActionResult;
  }

  function handleChooseDealing() {
    setDealingNextRound(false);
    setGameOverride(previewGame(scenario!.game, "opening"));
    setViewMode("board");
  }

  function showResultsMode(mode: DevResultsMode) {
    setDealingNextRound(false);
    setResultsMode(mode);
    setResultsReplayKey((current) => current + 1);
  }

  function replayCompletedDiscard() {
    if (!scenario) return;
    const replayGame = cloneGame(scenario.game);
    setViewMode("board");
    setGameOverride(replayGame);
    setBoardReplayKey((current) => current + 1);
    if (completedDiscardTimerRef.current) clearTimeout(completedDiscardTimerRef.current);
    completedDiscardTimerRef.current = setTimeout(() => {
      completedDiscardTimerRef.current = null;
      setGameOverride((current) => {
        const baseGame = current ? cloneGame(current) : cloneGame(replayGame);
        const discardCard = baseGame.hand[0];
        return discardCard ? discardFromHand(baseGame, 0, discardCard) : baseGame;
      });
    }, 500);
  }

  function enterLobbyRoom(code: string) {
    if (!room) return;

    setLobbyRoom({
      ...cloneRoom(room),
      code: code.trim().toUpperCase() || room.code,
      phase: "lobby",
      pendingDealChoice: undefined,
    });
    setLobbyRoomCode("");
  }

  return (
    <section className="mx-auto flex h-full min-h-0 w-full flex-1 flex-col gap-2 md:gap-4 [@media(max-height:600px)]:gap-2">
      {preview === "spectate" && viewMode === "board" ? (
        <SpectatorNotice onStopSpectating={async () => setViewMode("start")} />
      ) : null}
      {!preview ? (
        <div className="flex flex-none items-center justify-between gap-2 [@media(width<=46rem)]:flex-col-reverse [@media(width<=46rem)]:gap-1">
          <div className="flex min-h-8 max-w-full items-center gap-2 overflow-x-auto [@media(width<=46rem)]:empty:hidden">
            {viewMode === "results" ? (
              <>
                <ToggleGroup
                  deselectable={false}
                  value={[resultsMode]}
                  onValueChange={(value) => {
                    const nextMode = value[0];
                    if (nextMode === "round" || nextMode === "game") showResultsMode(nextMode);
                  }}
                  variant="outline"
                  size="sm"
                  spacing={0}
                  aria-label={m.results()}
                >
                  <ToggleGroupItem value="round">{m.round_results()}</ToggleGroupItem>
                  <ToggleGroupItem value="game">{m.game_winner()}</ToggleGroupItem>
                </ToggleGroup>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setResultsReplayKey((current) => current + 1)}
                >
                  {m.replay_celebration()}
                </Button>
              </>
            ) : viewMode === "board" ? (
              <Button type="button" variant="outline" size="sm" onClick={replayCompletedDiscard}>
                {m.replay_completed_discard()}
              </Button>
            ) : null}
          </div>
          <Tabs
            value={viewMode}
            onValueChange={(value) => setViewMode(value as DevViewMode)}
            className="max-w-full flex-none overflow-x-auto"
          >
            <TabsList aria-label={m.dev_preview_mode()}>
              <TabsTrigger value="start">{m.start()}</TabsTrigger>
              <TabsTrigger value="board">{m.board()}</TabsTrigger>
              <TabsTrigger value="deal">{m.deal()}</TabsTrigger>
              <TabsTrigger value="results">{m.results()}</TabsTrigger>
              <TabsTrigger value="cards">{m.cards()}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      ) : null}

      <div
        key={viewMode}
        className="flex min-h-0 flex-1 flex-col overflow-hidden md:overflow-visible [@media(max-height:600px)]:overflow-hidden"
      >
        {viewMode === "cards" ? (
          <CardDeckGallery />
        ) : viewMode === "start" ? (
          <div className="flex min-h-0 flex-1 overflow-auto">
            <GameLobbyView
              room={lobbyRoom && rematchAction ? { ...lobbyRoom, rematch } : lobbyRoom}
              rematchAction={lobbyRoom && rematchAction}
              game={null}
              completedGame={null}
              players={lobbyRoom ? players : []}
              roomCode={lobbyRoomCode}
              currentPlayerId={resolvedPerspectiveId}
              gameMode={gameMode}
              onGameModeChange={setGameMode}
              roomActions={{
                canCreateRoom: lobbyRoom == null,
                canJoinRoom: lobbyRoom == null && lobbyRoomCode.trim().length > 0,
                canLeaveRoom: lobbyRoom != null,
                canStartGame: lobbyRoom != null,
                canSelectGameMode: lobbyRoom != null,
              }}
              dealChoice={{
                pendingDealChoice: null,
                dealChooserName: null,
                isDealChooser: false,
              }}
              onRoomCodeChange={setLobbyRoomCode}
              onCreateRoom={() => enterLobbyRoom(room.code)}
              onJoinRoom={enterLobbyRoom}
              onStartGame={() => setViewMode("board")}
              onChooseDealing={handleChooseDealing}
              onLeaveRoom={() => setLobbyRoom(null)}
              onSendEmote={previewEmote}
            />
          </div>
        ) : viewMode === "deal" ? (
          <div className="mx-auto flex w-full max-w-xl flex-1 items-center-safe overflow-y-auto px-2 py-2">
            <DealChoicePanel
              players={players}
              dealChoice={{
                pendingDealChoice: {
                  dealerIndex: 3,
                  chooserIndex: 0,
                  chooserPlayerId: players[0]?.playerId ?? "player-avery",
                },
                dealChooserName: players[0]?.name ?? "Avery",
                isDealChooser: true,
              }}
              onChooseDealing={handleChooseDealing}
            />
          </div>
        ) : viewMode === "results" && resultsGame ? (
          <div className="flex min-h-0 flex-1 overflow-auto">
            <GameResultsView
              key={`${resultsMode}:${resultsReplayKey}`}
              room={resultsRoom}
              game={resultsGame}
              players={players}
              playerId={resolvedPerspectiveId}
              dealChoice={{
                pendingDealChoice: dealingNextRound
                  ? {
                      dealerIndex: players.length - 1,
                      chooserIndex: 0,
                      chooserPlayerId: resolvedPerspectiveId,
                    }
                  : null,
                dealChooserName: dealingNextRound ? (players[0]?.name ?? null) : null,
                isDealChooser: dealingNextRound,
              }}
              onNextRoundReady={async (_, __, ready) => {
                if (ready && readyPlayerIds.length === players.length - 1)
                  setDealingNextRound(true);
                else setRematchReady(ready);
              }}
              rematchAction={rematchAction}
              rematchReadyPlayerIds={rematchAction ? readyPlayerIds : undefined}
              onBackToLobby={() => {
                enterLobbyRoom(room.code);
                setViewMode("start");
              }}
              onChooseDealing={handleChooseDealing}
              onSendEmote={previewEmote}
            />
          </div>
        ) : (
          <GameBoardView
            key={boardReplayKey}
            game={game}
            viewerMode={preview === "spectate" ? "spectator" : "player"}
            spectatorCount={preview === "spectate" ? 1 : 0}
            roomCode={room.code}
            playerId={resolvedPerspectiveId}
            players={players}
            turnState={boardTurnState(game, resolvedPerspectiveId)}
            onDiscardCard={handleDiscardCard}
            onDrawFromDeck={() => updateGame(drawFromDeck)}
            onDrawFromDiscard={() => updateGame(drawFromDiscard)}
            onPlayTableAndDiscard={handlePlayTableAndDiscard}
            onSendEmote={previewEmote}
          />
        )}
      </div>
    </section>
  );
}
