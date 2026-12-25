import {
  MAX_PLAYERS,
  ClientError,
  type DealingChoiceRequest,
  type GameMode,
} from "@compositions/protocol";
import { handPoints, handSize, newDeck, shuffle, specialWin, type Card } from "./cards";
import { gameOver, inProgress, roundOver, newPlayer, type State, type Player } from "./state";

export function activeSeat(players: Player[], from: number, direction: 1 | -1 = 1) {
  for (let offset = 1; offset <= players.length; offset++) {
    const seat = (from + direction * offset + players.length) % players.length;
    if (!players[seat]!.forfeited) return seat;
  }
  throw new ClientError("not_enough_players");
}

export function startGame(
  ids: string[],
  mode: GameMode,
  dealerIndex: number,
  choice: DealingChoiceRequest,
  deck?: Card[],
) {
  if (ids.length > MAX_PLAYERS) throw new ClientError("room_full");
  if (new Set(ids).size !== ids.length) throw new ClientError("already_in_room");
  return deal(ids.map(newPlayer), 1, mode, dealerIndex, choice, deck);
}

export function nextRound(state: State, choice: DealingChoiceRequest, deck?: Card[]) {
  if (state.phase !== roundOver) throw new ClientError("cannot_start_next_round");
  return deal(
    state.players,
    state.round + 1,
    state.gameMode,
    activeSeat(state.players, state.dealerIndex),
    choice,
    deck,
  );
}

function deal(
  previous: Player[],
  round: number,
  gameMode: GameMode,
  dealerIndex: number,
  { dealType, order, cutSize }: DealingChoiceRequest,
  deck = shuffle(newDeck()),
): State {
  const seats = previous.flatMap((p, i) => (p.forfeited ? [] : [i]));
  if (seats.length < 2) throw new ClientError("not_enough_players");
  if (!seats.includes(dealerIndex)) throw new ClientError("invalid_dealing_order");
  if (cutSize === undefined) throw new ClientError("cut_size_required");
  const count = seats.length * handSize;
  if (cutSize < 0 || cutSize > deck.length - count || count >= deck.length)
    throw new ClientError("invalid_cut_size");
  const first = seats.indexOf(dealerIndex) + 1;
  const sequence = dealType === "tap" ? order : [...seats.slice(first), ...seats.slice(0, first)];
  if (sequence?.length !== seats.length || !seats.every((s) => sequence.includes(s)))
    throw new ClientError("invalid_dealing_order");

  const players = previous.map((p): Player => ({
    ...p,
    hand: [],
    pointsGained: 0,
    unadjustedTotalPoints: p.totalPoints,
    hasOpened: false,
    statistics: { ...p.statistics, roundsPlayed: p.statistics.roundsPlayed + Number(!p.forfeited) },
  }));
  for (let i = 0; i < count; i++) {
    const seat = sequence[dealType === "tap" ? Math.floor(i / handSize) : i % sequence.length]!;
    players[seat]!.hand.push(deck[cutSize + i]!);
  }
  const [discard, ...drawPile] = [...deck.slice(cutSize + count), ...deck.slice(0, cutSize)];
  const game: State = {
    players,
    drawPile,
    discardPile: [discard!],
    gameMode,
    round,
    dealerIndex,
    activeCompositions: [],
    phase: inProgress,
    roundWinnerIndex: -1,
    turn: { number: 1, playerIndex: 0, hasDrawn: false, mustUseDiscardDraw: false },
  };
  const winner = players.findIndex((p) => !p.forfeited && specialWin(p.hand) !== null);
  if (winner >= 0) finishRound(game, winner);
  else game.turn.playerIndex = activeSeat(players, dealerIndex);
  return game;
}

function recordHand(player: Player, round: number) {
  const stats = player.statistics;
  if (stats.lastScoredRound === round || stats.roundsPlayed < round) return;
  stats.lastScoredRound = round;
  stats.cardsRemaining += player.hand.length;
  stats.handPoints += handPoints(player.hand);
  stats.mostCardsRemaining = Math.max(stats.mostCardsRemaining, player.hand.length);
}

function recordResult(game: State, winner: number) {
  game.roundWinnerIndex = winner;
  game.turn.hasDrawn = false;
  delete game.turn.discardDrawCard;
  game.turn.mustUseDiscardDraw = false;
  for (const [i, p] of game.players.entries()) {
    const s = p.statistics;
    if (s.lastRecordedRound === game.round || s.roundsPlayed < game.round) continue;
    s.lastRecordedRound = game.round;
    if (i === winner) {
      s.roundsWon++;
      s.currentRoundWinStreak++;
      if (!s.roundStreakBroken) s.startingRoundWinStreak++;
      s.longestRoundWinStreak = Math.max(s.longestRoundWinStreak, s.currentRoundWinStreak);
    } else {
      s.currentRoundWinStreak = 0;
      s.roundStreakBroken = true;
    }
  }
}

export function finishRound(game: State, winner: number) {
  recordResult(game, winner);
  let inflicted = 0;
  let highest = 0;
  let opponentsLeft = false;
  for (const [i, p] of game.players.entries()) {
    recordHand(p, game.round);
    p.pointsGained = i === winner || p.forfeited ? 0 : handPoints(p.hand);
    p.totalPoints += p.pointsGained;
    p.unadjustedTotalPoints = p.totalPoints;
    p.statistics.penaltyPoints += p.pointsGained;
    p.statistics.largestRoundPenalty = Math.max(p.statistics.largestRoundPenalty, p.pointsGained);
    inflicted += p.pointsGained;
    if (!p.forfeited && p.totalPoints <= 100) {
      highest = Math.max(highest, p.totalPoints);
      if (i !== winner) opponentsLeft = true;
    }
  }
  const player = game.players[winner]!;
  const stats = player.statistics;
  stats.pointsInflicted += inflicted;
  stats.largestRoundPointsInflicted = Math.max(stats.largestRoundPointsInflicted, inflicted);
  const win = specialWin(player.hand);
  if (win) stats[win]++;
  game.phase = game.gameMode === "quick" || !opponentsLeft ? gameOver : roundOver;
  if (game.phase === roundOver) {
    for (const p of game.players) if (!p.forfeited && p.totalPoints > 100) p.totalPoints = highest;
  }
}

export function advanceTurn(game: State) {
  game.turn = {
    number: game.turn.number + 1,
    playerIndex: activeSeat(game.players, game.turn.playerIndex),
    hasDrawn: false,
    mustUseDiscardDraw: false,
  };
  recycle(game);
}

export function recycle(game: State) {
  if (!game.drawPile.length && game.discardPile.length > 1) {
    game.drawPile = game.discardPile.splice(1).reverse();
  }
}

export function endWithoutWinner(game: State): State {
  if (game.phase === gameOver) throw new ClientError("game_not_in_progress");
  return {
    ...game,
    phase: gameOver,
    roundWinnerIndex: -1,
    turn: {
      number: game.turn.number,
      playerIndex: game.turn.playerIndex,
      hasDrawn: false,
      mustUseDiscardDraw: false,
    },
  };
}

export function forfeit(state: State, playerId: string) {
  if (state.phase === gameOver) throw new ClientError("game_not_in_progress");
  const game = structuredClone(state);
  const player = game.players.find((p) => p.id === playerId);
  if (!player) throw new ClientError("player_not_found");
  if (player.forfeited) throw new ClientError("already_forfeited");
  player.statistics.forfeitOrder =
    1 + Math.max(...game.players.map((p) => p.statistics.forfeitOrder));
  recordHand(player, game.round);
  if (player.hand.length) game.drawPile = shuffle([...game.drawPile, ...player.hand]);
  player.hand = [];
  player.forfeited = true;
  player.pointsGained = 0;
  player.unadjustedTotalPoints = player.totalPoints;
  const remaining = game.players.filter((p) => !p.forfeited);
  if (remaining.length === 1) {
    recordResult(game, game.players.indexOf(remaining[0]!));
    game.phase = gameOver;
  } else if (game.phase === inProgress && game.players[game.turn.playerIndex] === player)
    advanceTurn(game);
  return game;
}

export function placement(game: State, player: Player) {
  if (game.phase !== gameOver || game.roundWinnerIndex < 0) return 0;
  const winner = game.players[game.roundWinnerIndex]!;
  if (player === winner) return 1;
  if (player.forfeited) return game.players.length - player.statistics.forfeitOrder + 1;
  return (
    2 +
    game.players.filter((p) => p !== winner && !p.forfeited && p.totalPoints < player.totalPoints)
      .length
  );
}
