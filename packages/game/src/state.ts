import { z } from "zod";
import { compose } from "./compositions";
import {
  MAX_PLAYERS,
  card,
  composition,
  turn,
  mode,
  type GameSnapshot,
} from "@compositions/protocol";

export const inProgress = 1,
  roundOver = 2,
  gameOver = 3;

const count = z.int().nonnegative();
export const statisticsSchema = z.object({
  roundsPlayed: count.default(0),
  roundsWon: count.default(0),
  sameSuitWins: count.default(0),
  sixPairsWins: count.default(0),
  turnsTaken: count.default(0),
  cardsDrawnFromDeck: count.default(0),
  cardsDrawnFromDiscard: count.default(0),
  cardsDiscarded: count.default(0),
  cardsPlayed: count.default(0),
  compositionsCreated: count.default(0),
  setsCreated: count.default(0),
  runsCreated: count.default(0),
  additionsDone: count.default(0),
  compositionsCompleted: count.default(0),
  setsCompleted: count.default(0),
  runsCompleted: count.default(0),
  jokersPlayed: count.default(0),
  jokersReclaimed: count.default(0),
  cardsRemaining: count.default(0),
  handPoints: count.default(0),
  penaltyPoints: count.default(0),
  pointsInflicted: count.default(0),
  largestRoundPenalty: count.default(0),
  largestRoundPointsInflicted: count.default(0),
  mostCardsRemaining: count.default(0),
  roundsOpened: count.default(0),
  fastestOpeningTurn: count.default(0),
  currentRoundWinStreak: count.default(0),
  longestRoundWinStreak: count.default(0),
  startingRoundWinStreak: count.default(0),
  forfeitOrder: count.default(0),
  lastRecordedRound: count.default(0),
  lastScoredRound: count.default(0),
  roundStreakBroken: z.boolean().default(false),
});
export type Statistics = z.infer<typeof statisticsSchema>;
const playerSchema = z.object({
  id: z.string().min(1),
  hand: card.array().max(13),
  totalPoints: count,
  pointsGained: count,
  unadjustedTotalPoints: count,
  hasOpened: z.boolean(),
  forfeited: z.boolean(),
  statistics: statisticsSchema,
});
export const gameStateSchema = z
  .object({
    gameMode: mode,
    players: playerSchema.array().min(2).max(MAX_PLAYERS),
    activeCompositions: composition
      .refine((group) => !!compose(group.cards, group.type))
      .array()
      .max(36),
    drawPile: card.array().max(108),
    discardPile: card.array().max(108),
    phase: z.literal([inProgress, roundOver, gameOver]),
    round: z.int().positive(),
    dealerIndex: count,
    turn: turn.extend({ discardDrawCard: card.optional() }),
    roundWinnerIndex: z.int().min(-1),
  })
  .refine(
    (g) =>
      g.turn.playerIndex < g.players.length &&
      g.dealerIndex < g.players.length &&
      g.roundWinnerIndex < g.players.length &&
      new Set(g.players.map((p) => p.id)).size === g.players.length &&
      g.turn.mustUseDiscardDraw === !!g.turn.discardDrawCard &&
      (!g.turn.mustUseDiscardDraw || g.turn.hasDrawn) &&
      (g.phase !== inProgress || !g.players[g.turn.playerIndex]?.forfeited),
  );
export type State = z.infer<typeof gameStateSchema>;
export type Player = State["players"][number];

export function newPlayer(id: string): Player {
  return {
    id,
    hand: [],
    totalPoints: 0,
    pointsGained: 0,
    unadjustedTotalPoints: 0,
    hasOpened: false,
    forfeited: false,
    statistics: statisticsSchema.parse({}),
  };
}

export function snapshot(state: State, viewerId?: string): GameSnapshot {
  const reveal = state.phase !== inProgress;
  const { number, playerIndex, hasDrawn, mustUseDiscardDraw } = state.turn;
  return {
    gameMode: state.gameMode,
    phase: state.phase,
    round: state.round,
    dealerIndex: state.dealerIndex,
    roundWinnerIndex: state.roundWinnerIndex,
    turn: {
      number,
      playerIndex,
      hasDrawn,
      mustUseDiscardDraw,
      playerId: state.players[playerIndex]!.id,
    },
    players: state.players.map((p) => ({
      playerId: p.id,
      handCount: p.hand.length,
      totalPoints: p.totalPoints,
      pointsGained: p.pointsGained,
      hasOpened: p.hasOpened,
      unadjustedTotalPoints: p.unadjustedTotalPoints,
      ...(p.forfeited ? { forfeited: true } : {}),
      ...(reveal && p.hand.length ? { hand: p.hand } : {}),
    })),
    hand: state.players.find((p) => p.id === viewerId)?.hand ?? [],
    drawPileCount: state.drawPile.length,
    discardPile: state.discardPile,
    activeCompositions: state.activeCompositions,
  };
}

export function reportSnapshot(state: State) {
  return {
    ...state,
    version: 1,
    maxPlayers: MAX_PLAYERS,
    activeCompositions: state.activeCompositions.map(({ type, cards }) => ({
      variant: type,
      cards,
    })),
  };
}
