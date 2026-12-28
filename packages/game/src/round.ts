import { ClientError } from "@compositions/protocol";
import { handPoints, shuffle, specialWin } from "./cards";
import { gameOver, inProgress, roundOver, type State, type Player } from "./state";

export function activeSeat(players: Player[], from: number, direction: 1 | -1 = 1) {
  for (let offset = 1; offset <= players.length; offset++) {
    const seat = (from + direction * offset + players.length) % players.length;
    if (!players[seat]!.forfeited) return seat;
  }
  throw new ClientError("not_enough_players");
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
