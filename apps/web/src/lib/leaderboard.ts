import { infiniteQueryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { leaderboardKey } from "#/stats/queries";
import { requestBackend } from "./backend-request";

import {
  LEADERBOARD_PAGE_SIZE,
  leaderboardMetricSchema,
  type LeaderboardMetric,
  leaderboardScopeSchema,
  type LeaderboardScope,
  leaderboardPageSchema,
} from "@compositions/protocol/http";

export const getLeaderboardPage = createServerFn({ method: "GET" })
  .validator(
    z.object({
      cursor: z.string().nullable(),
      metric: leaderboardMetricSchema,
      scope: leaderboardScopeSchema,
    }),
  )
  .handler(async ({ data }) => {
    setResponseHeader("cache-control", "private, no-store");
    const search = new URLSearchParams({
      limit: String(LEADERBOARD_PAGE_SIZE),
      metric: data.metric,
      scope: data.scope,
    });
    if (data.cursor) search.set("cursor", data.cursor);

    const response = await requestBackend(`/api/leaderboard?${search}`, { forwardSession: true });
    if (!response.ok) throw new Error(`failed to load leaderboard: ${response.status}`);
    return leaderboardPageSchema.parse(await response.json());
  });

export function leaderboardInfiniteOptions(
  playerId: string,
  metric: LeaderboardMetric,
  scope: LeaderboardScope,
) {
  return infiniteQueryOptions({
    queryKey: leaderboardKey(playerId, metric, scope),
    queryFn: ({ pageParam }) => getLeaderboardPage({ data: { cursor: pageParam, metric, scope } }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 30_000,
  });
}
