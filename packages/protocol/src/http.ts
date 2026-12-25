import { MAX_PLAYERS, card } from "./snapshots";
import { z } from "zod";

// Guest names are shared with the table. Reject control characters, bidi
// overrides and whitespace-only input before creating a session.
export const guestNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]*$/u);

export const authSessionSchema = z
  .object({
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      image: z.string(),
      isAdmin: z.boolean(),
      isGuest: z.boolean().optional(),
      onboardingVersion: z.int(),
      requiredOnboardingVersion: z.int(),
    }),
  })
  .nullable();
export type AuthSession = z.infer<typeof authSessionSchema>;

const adminAnalyticsTotalsSchema = z.object({
  games: z.number().int().nonnegative(),
  activePlayers: z.number().int().nonnegative(),
  activePlaytimeSeconds: z.number().int().nonnegative(),
  healthyFinishRate: z.number().min(0).max(1),
  bugReports: z.number().int().nonnegative(),
  bugsResolved: z.number().int().nonnegative(),
  medianBugResolutionSeconds: z.number().nonnegative(),
});

const adminAnalyticsPointSchema = z.object({
  date: z.iso.date(),
  games: z.number().int().nonnegative(),
  activePlayers: z.number().int().nonnegative(),
  newPlayers: z.number().int().nonnegative(),
  returningPlayers: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  forfeit: z.number().int().nonnegative(),
  mutualEnd: z.number().int().nonnegative(),
  technicalAbort: z.number().int().nonnegative(),
  abandoned: z.number().int().nonnegative(),
  inProgress: z.number().int().nonnegative(),
  bugReports: z.number().int().nonnegative(),
  bugsResolved: z.number().int().nonnegative(),
});

export const adminAnalyticsSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  current: adminAnalyticsTotalsSchema,
  previous: adminAnalyticsTotalsSchema,
  points: z.array(adminAnalyticsPointSchema),
});
export type AdminAnalytics = z.infer<typeof adminAnalyticsSchema>;
export type AdminAnalyticsTotals = z.infer<typeof adminAnalyticsTotalsSchema>;

export const adminAnalyticsRangeSchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
  })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    return days >= 0 && days < 366;
  });
export type AdminAnalyticsRange = z.infer<typeof adminAnalyticsRangeSchema>;

const bugReportBaseSchema = z.object({
  id: z.uuid(),
  roomCode: z.string().min(1),
  reporterPlayerId: z.string().min(1),
  description: z.string().min(1),
  round: z.number().int().positive(),
  turn: z.number().int().positive(),
  requestedAbort: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const adminBugReportSummarySchema = bugReportBaseSchema;
export type AdminBugReportSummary = z.infer<typeof adminBugReportSummarySchema>;

export const adminBugReportPageSchema = z.object({
  reports: z.array(adminBugReportSummarySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalItems: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export type AdminBugReportPage = z.infer<typeof adminBugReportPageSchema>;

export const adminBugReportDetailSchema = bugReportBaseSchema.extend({
  reporterUserId: z.uuid().optional(),
  gameState: z.json(),
});
export type AdminBugReportDetail = z.infer<typeof adminBugReportDetailSchema>;

export const persistedCardSchema = card;
export const persistedGameStateSchema = z.looseObject({
  version: z.number().int().positive(),
  gameMode: z.enum(["full", "quick"]).optional(),
  players: z.array(
    z.looseObject({
      id: z.string().min(1),
      hand: z.array(persistedCardSchema),
      totalPoints: z.number().int(),
      pointsGained: z.number().int(),
      unadjustedTotalPoints: z.number().int().optional(),
      hasOpened: z.boolean(),
      forfeited: z.boolean().optional(),
    }),
  ),
  activeCompositions: z.array(
    z.looseObject({
      variant: z.string(),
      cards: z.array(persistedCardSchema),
    }),
  ),
  drawPile: z.array(persistedCardSchema),
  discardPile: z.array(persistedCardSchema),
  maxPlayers: z.number().int().positive(),
  phase: z.number().int().min(0).max(3),
  round: z.number().int().positive(),
  dealerIndex: z.number().int().nonnegative(),
  turn: z.looseObject({
    number: z.number().int().positive(),
    playerIndex: z.number().int().nonnegative(),
    hasDrawn: z.boolean(),
    mustUseDiscardDraw: z.boolean(),
    discardDrawCard: persistedCardSchema.optional(),
  }),
  roundWinnerIndex: z.number().int(),
});
export type PersistedGameState = z.infer<typeof persistedGameStateSchema>;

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
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalItems: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type PlayerGameHistory = z.infer<typeof playerGameHistorySchema>;
export const gameHistoryFilterSchema = z.enum(["all", "full", "quick"]);
export type GameHistoryFilter = z.infer<typeof gameHistoryFilterSchema>;
