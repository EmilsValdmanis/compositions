import { createFileRoute } from "@tanstack/react-router";
import { LeaderboardPage } from "#/stats/leaderboard-page";
import { DEFAULT_LEADERBOARD_METRIC } from "@compositions/protocol/http";
import { initialLeaderboardScope } from "#/stats/queries";
import { leaderboardInfiniteOptions } from "#/lib/leaderboard";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_protected/leaderboard")({
  loader: async ({ context }) => {
    await context.queryClient.prefetchInfiniteQuery(
      leaderboardInfiniteOptions(
        context.session.user.id,
        DEFAULT_LEADERBOARD_METRIC,
        initialLeaderboardScope(context.session.user.isGuest),
      ),
    );
  },
  head: () => ({
    meta: [{ title: pageTitle(m.leaderboard()) }],
  }),
  component: LeaderboardRoute,
});

function LeaderboardRoute() {
  const { session } = Route.useRouteContext();
  return <LeaderboardPage playerId={session.user.id} isGuest={session.user.isGuest} />;
}
