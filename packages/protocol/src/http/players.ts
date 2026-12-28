import { MAX_PLAYERS } from "../snapshots";
import { z } from "zod";
import { paginationFields } from "./pagination";

export const playerStatisticsSchema = z.object({
  gamesPlayed: z.number(),
  gamesWon: z.number(),
  totalPlacement: z.number(),
  totalPlaytimeSeconds: z.number(),
  roundsPlayed: z.number(),
  roundsWon: z.number(),
  compositionsCreated: z.number(),
  setsCreated: z.number(),
  runsCreated: z.number(),
  pointsInflicted: z.number(),
  penaltyPoints: z.number(),
  currentGameWinStreak: z.number(),
  longestGameWinStreak: z.number(),
  currentRoundWinStreak: z.number(),
  longestRoundWinStreak: z.number(),
});

export const playerProfileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  imageUrl: z.string(),
  rankedFull: playerStatisticsSchema,
  quick: playerStatisticsSchema,
});

export type PlayerProfile = z.infer<typeof playerProfileSchema>;

export const playerGameHistoryItemSchema = z.object({
  id: z.uuid(),
  status: z.enum(["completed", "forfeit"]),
  gameMode: z.enum(["quick", "full"]),
  ranked: z.boolean(),
  completedAt: z.iso.datetime({ offset: true }),
  placement: z.number().int().positive(),
  playerCount: z.number().int().min(2).max(MAX_PLAYERS),
  won: z.boolean(),
  forfeited: z.boolean(),
  totalPoints: z.number().int().nonnegative(),
  roundsPlayed: z.number().int().positive(),
  roundsWon: z.number().int().nonnegative(),
  playtimeSeconds: z.number().int().nonnegative(),
});

export const playerGameHistorySchema = z.object({
  games: z.array(playerGameHistoryItemSchema),
  ...paginationFields,
});

export type PlayerGameHistory = z.infer<typeof playerGameHistorySchema>;
export const gameHistoryFilterSchema = z.enum(["all", "full", "quick"]);
export type GameHistoryFilter = z.infer<typeof gameHistoryFilterSchema>;
