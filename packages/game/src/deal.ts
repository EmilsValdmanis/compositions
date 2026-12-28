import {
  MAX_PLAYERS,
  ClientError,
  type DealingChoiceRequest,
  type GameMode,
} from "@compositions/protocol";
import { handSize, newDeck, shuffle, specialWin, type Card } from "./cards";
import { inProgress, roundOver, newPlayer, type State, type Player } from "./state";
import { activeSeat, finishRound } from "./round";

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
