import { ReadyButton } from "#/components/game/ready-button";
import {
  draftCompositionPointTotal,
  handPoints,
  minimumOpeningPoints,
  newDeck,
} from "@compositions/game";
import { cardsEqual } from "#/components/game/card";
import { useEffect, useRef, useState } from "react";
import { initialLobbyState } from "#/lib/game-lobby-state";
import { useGameTitle } from "#/lib/page-title";
import { useGameSoundEvents } from "#/lib/game-sound-events";
import { mockScenarios } from "#/dev/mock-game-scenarios";
import { SpectatorNotice } from "#/components/game/spectator-notice";
import { GameBoardView } from "#/components/game/game-board-view";
import { GameCard } from "#/components/game/game-card";
import { isCompleteDraftComposition } from "#/components/game/game-card-utils";
import { DealChoicePanel } from "#/components/game/deal-choice-panel";
import { GameLobbyView } from "#/components/game/game-lobby-view";
import { GameResultsView } from "#/components/game/game-results-view";
import { boardTurnState } from "#/components/game/game-board-view-state";
import { Button } from "#/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import {
  type ActionResult,
  type CardSnapshot,
  type DraftCompositionSnapshot,
  type GameMode,
  type GameSnapshot,
  type RoomSnapshot,
  type PlayerSnapshot,
  type TablePlayRequest,
} from "@compositions/protocol";
import { m } from "#/paraglide/messages.js";

const scenarios = mockScenarios;
const previewGameId = "0b853fbb-32ac-4c9e-b88a-c71640a898e9";
type DevViewMode = "start" | "board" | "deal" | "results" | "cards";
type DevResultsMode = "round" | "game";

const deckRanks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1] as const;
const deckSuits = [3, 0, 2, 1] as const;

function CardDeckGallery() {
  return (
    <div className="flex overflow-auto p-3 md:p-5">
      <div className="m-auto flex w-max min-w-full flex-col gap-2.5">
        {deckSuits.map((suit) => (
          <div key={suit} className="flex w-max gap-2">
            {deckRanks.map((rank) => (
              <GameCard key={`${rank}-${suit}`} card={{ rank, suit }} />
            ))}
          </div>
        ))}
        <div className="flex w-max gap-2">
          <GameCard card={{ isJoker: true }} />
          <GameCard card={{ isJoker: true }} />
        </div>
      </div>
    </div>
  );
}

function cloneCards(cards: CardSnapshot[]) {
  return cards.map((card) => ({ ...card }));
}

function cloneDrafts(drafts: DraftCompositionSnapshot[] | undefined) {
  return drafts?.map((draft) => ({
    ...draft,
    cardPlacements: draft.cardPlacements?.map((placement) => ({ ...placement })),
    cards: cloneCards(draft.cards),
  }));
}

function cloneGame(game: GameSnapshot): GameSnapshot {
  return {
    ...game,
    turn: { ...game.turn },
    players: game.players.map((player) => ({
      ...player,
      hand: player.hand ? cloneCards(player.hand) : undefined,
    })),
    hand: cloneCards(game.hand),
    discardPile: cloneCards(game.discardPile),
    activeCompositions: game.activeCompositions.map((composition) => ({
      ...composition,
      cards: cloneCards(composition.cards),
      jokerRepresentations: composition.jokerRepresentations
        ? Object.fromEntries(
            Object.entries(composition.jokerRepresentations).map(([key, cards]) => [
              key,
              cloneCards(cards),
            ]),
          )
        : undefined,
    })),
    turnActivity: game.turnActivity
      ? {
          ...game.turnActivity,
          baselineCompositions: game.turnActivity.baselineCompositions?.map((composition) => ({
            ...composition,
            cards: cloneCards(composition.cards),
            jokerRepresentations: composition.jokerRepresentations
              ? Object.fromEntries(
                  Object.entries(composition.jokerRepresentations).map(([key, cards]) => [
                    key,
                    cloneCards(cards),
                  ]),
                )
              : undefined,
          })),
          draftCompositions: cloneDrafts(game.turnActivity.draftCompositions),
          compositionActivities: game.turnActivity.compositionActivities?.map((activity) => ({
            ...activity,
            cardActivities: activity.cardActivities ? { ...activity.cardActivities } : undefined,
          })),
        }
      : undefined,
  };
}

function cloneRoom(room: RoomSnapshot): RoomSnapshot {
  return {
    ...room,
    pendingDealChoice: room.pendingDealChoice ? { ...room.pendingDealChoice } : undefined,
    players: room.players.map((player) => ({ ...player })),
  };
}

const leftoverHandsByPlayerId: Record<string, CardSnapshot[]> = {
  "player-avery": [],
  "player-blair": [
    { rank: 3, suit: 0 },
    { rank: 6, suit: 2 },
    { rank: 11, suit: 3 },
    { isJoker: true },
    { rank: 13, suit: 0 },
    { rank: 1, suit: 1 },
  ],
  "player-casey": [
    { rank: 2, suit: 3 },
    { rank: 7, suit: 0 },
    { rank: 10, suit: 1 },
    { rank: 12, suit: 2 },
    { rank: 4, suit: 0 },
    { rank: 8, suit: 3 },
    { rank: 9, suit: 1 },
    { rank: 5, suit: 2 },
    { rank: 6, suit: 0 },
  ],
  "player-devon": [{ rank: 1, suit: 0 }],
};

function revealLeftoverHands(game: GameSnapshot, final: boolean): GameSnapshot {
  return {
    ...game,
    players: game.players.map((player) => {
      const hand = leftoverHandsByPlayerId[player.playerId];

      if (!hand) {
        return player;
      }

      const pointsGained = handPoints(hand);
      // The round preview shows Casey flying back to Blair's score. In the
      // final standings all three opponents have crossed 100.
      const totalPoints =
        final && hand.length
          ? 100 + pointsGained
          : player.playerId === "player-blair"
            ? player.totalPoints + pointsGained
            : player.totalPoints;
      return {
        ...player,
        pointsGained,
        totalPoints,
        unadjustedTotalPoints: final ? undefined : player.unadjustedTotalPoints,
        hand: cloneCards(hand),
        handCount: hand.length,
      };
    }),
  };
}

function drawFromDeck(game: GameSnapshot) {
  if (game.drawPileCount <= 0 || game.turn.hasDrawn) {
    return game;
  }

  const nextRank = ((game.turn.number + game.round + game.hand.length) % 13) + 1;
  const nextSuit = (game.turn.playerIndex + game.hand.length) % 4;

  return {
    ...game,
    hand: [...game.hand, { rank: nextRank, suit: nextSuit }],
    drawPileCount: Math.max(0, game.drawPileCount - 1),
    turn: {
      ...game.turn,
      hasDrawn: true,
    },
  };
}

function drawFromDiscard(game: GameSnapshot) {
  const [topDiscard, ...remainingDiscard] = game.discardPile;
  if (game.turn.hasDrawn || !topDiscard) return game;

  return {
    ...game,
    hand: [...game.hand, topDiscard],
    discardPile: remainingDiscard,
    turn: {
      ...game.turn,
      hasDrawn: true,
      mustUseDiscardDraw: true,
    },
  };
}

function discardFromHand(game: GameSnapshot, cardIndex: number, expectedCard: CardSnapshot) {
  if (!game.turn.hasDrawn) {
    return game;
  }

  const selected = game.hand[cardIndex];
  if (!selected || !cardsEqual(selected, expectedCard)) {
    cardIndex = game.hand.findIndex((card) => cardsEqual(card, expectedCard));
  }
  if (cardIndex < 0) {
    return game;
  }

  const nextHand = [...game.hand];
  const [discardedCard] = nextHand.splice(cardIndex, 1);
  const nextDiscardPile = cloneCards(game.discardPile);
  const remainingCompositions = game.activeCompositions.filter((composition) => {
    if (!composition.complete) return true;

    for (let index = composition.cards.length - 1; index >= 0; index -= 1) {
      const card = composition.cards[index];
      if (card) nextDiscardPile.unshift({ ...card });
    }
    return false;
  });
  if (discardedCard) nextDiscardPile.unshift(discardedCard);
  const nextPlayerIndex = (game.turn.playerIndex + 1) % game.players.length;
  const nextPlayer = game.players[nextPlayerIndex];

  return {
    ...game,
    hand: nextHand,
    drawPileCount: game.drawPileCount || nextDiscardPile.length - 1,
    discardPile: game.drawPileCount ? nextDiscardPile : nextDiscardPile.slice(0, 1),
    activeCompositions: remainingCompositions,
    turn: {
      ...game.turn,
      number: game.turn.number + 1,
      playerIndex: nextPlayerIndex,
      playerId: nextPlayer?.playerId,
      hasDrawn: false,
      mustUseDiscardDraw: false,
    },
  };
}

function applyTablePlay(game: GameSnapshot, play: TablePlayRequest) {
  const nextHand = [...game.hand];

  function removeCard(card: CardSnapshot) {
    const index = nextHand.findIndex((item) => cardsEqual(item, card));

    if (index >= 0) {
      nextHand.splice(index, 1);
    }
  }

  const nextCompositions = game.activeCompositions.map((composition) => ({
    ...composition,
    cards: cloneCards(composition.cards),
    jokerRepresentations: composition.jokerRepresentations
      ? Object.fromEntries(
          Object.entries(composition.jokerRepresentations).map(([key, cards]) => [
            key,
            cloneCards(cards),
          ]),
        )
      : undefined,
  }));

  for (const composition of play.compositions) {
    composition.cards.forEach(removeCard);
    nextCompositions.push({
      type: "run",
      cards: cloneCards(composition.cards),
      points: composition.cards.length * 10,
      complete: isCompleteDraftComposition(composition.cards),
      jokerRepresentations: undefined,
    });
  }

  for (const addition of play.additions) {
    addition.cards.forEach(removeCard);
    const target = nextCompositions[addition.compositionIndex];
    if (target) {
      const insertIndex = addition.insertIndex ?? target.cards.length;
      target.cards.splice(insertIndex, 0, ...cloneCards(addition.cards));
      target.points += addition.cards.length * 5;
      target.complete = isCompleteDraftComposition(target.cards, target.type);
    }
  }

  for (const reclaim of play.reclaims) {
    removeCard(reclaim.replacementCard);
    const target = nextCompositions[reclaim.compositionIndex];
    if (!target || !target.cards[reclaim.jokerIndex]?.isJoker) {
      continue;
    }

    target.jokerRepresentations = {
      ...target.jokerRepresentations,
      [reclaim.jokerIndex]: [reclaim.replacementCard],
    };
  }

  return {
    ...game,
    hand: nextHand,
    activeCompositions: nextCompositions,
  };
}

type DevPreview =
  | DevViewMode
  | "lobby"
  | "member"
  | "recycle"
  | "opening"
  | "draw"
  | "busy"
  | "winner"
  | "watch"
  | "spectate";

function previewGame(game: GameSnapshot, preview?: DevPreview) {
  const snapshot = cloneGame(game);
  if (preview === "board" || preview === "draw" || preview === "opening" || preview === "recycle") {
    snapshot.activeCompositions = snapshot.activeCompositions.slice(2, 4);
    snapshot.turn.hasDrawn = preview === "board" || preview === "recycle";
    snapshot.hand = snapshot.hand.slice(0, snapshot.turn.hasDrawn ? 13 : 12);
    snapshot.turnActivity = undefined;
  }
  if (preview === "recycle") {
    snapshot.drawPileCount = 0;
    snapshot.discardPile = newDeck().slice(5, 41);
    snapshot.players[2] = { ...snapshot.players[2]!, forfeited: true, handCount: 0 };
  }
  if (preview === "opening") {
    snapshot.round = 1;
    snapshot.turn.number = 1;
    snapshot.activeCompositions = [];
    snapshot.drawPileCount = 59;
    snapshot.discardPile = snapshot.discardPile.slice(0, 1);
    for (const player of snapshot.players) {
      player.handCount = 12;
      player.totalPoints = 0;
      player.hasOpened = false;
    }
  }
  if (preview === "spectate") snapshot.hand = [];
  return snapshot;
}

export function DevGameUi({ preview }: { preview?: DevPreview } = {}) {
  const scenario = scenarios[preview === "watch" || preview === "spectate" ? 1 : 0];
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
    updateGame((current) => discardFromHand(applyTablePlay(current, play), cardIndex, card));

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
        <div className="dev-controls">
          <div className="flex min-h-8 max-w-full items-center gap-2 overflow-x-auto">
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
