import { z } from "zod";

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
