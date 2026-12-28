import { z } from "zod";

export const LEADERBOARD_PAGE_SIZE = 50;
export const DEFAULT_LEADERBOARD_METRIC = "elo" as const;
export const DEFAULT_LEADERBOARD_SCOPE = "friends" as const;

export const leaderboardMetricSchema = z.enum([
  "elo",
  "wins",
  "games",
  "playtime",
  "rounds",
  "points",
]);
export type LeaderboardMetric = z.infer<typeof leaderboardMetricSchema>;
export const leaderboardScopeSchema = z.enum(["friends", "global"]);
export type LeaderboardScope = z.infer<typeof leaderboardScopeSchema>;

export const leaderboardPlayerSchema = z.object({
  // The server owns tier identifiers. New tiers must not break older clients.
  tier: z.string().min(1).optional(),
  rank: z.number().int().positive(),
  score: z.number().int().nonnegative(),
  playerId: z.uuid(),
  name: z.string(),
  imageUrl: z.string(),
  wins: z.number().int().nonnegative(),
  gamesPlayed: z.number().int().positive(),
  roundsWon: z.number().int().nonnegative(),
  pointsInflicted: z.number().int().nonnegative(),
  totalPlaytimeSeconds: z.number().int().nonnegative(),
});

export type LeaderboardPlayer = z.infer<typeof leaderboardPlayerSchema>;

export const leaderboardPageSchema = z.object({
  reset: z.boolean().default(false),
  metric: leaderboardMetricSchema,
  scope: leaderboardScopeSchema,
  players: z.array(leaderboardPlayerSchema),
  nextCursor: z.string().nullable(),
  placement: leaderboardPlayerSchema.nullable(),
});

export type LeaderboardPage = z.infer<typeof leaderboardPageSchema>;
