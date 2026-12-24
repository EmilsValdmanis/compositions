import { createFileRoute } from "@tanstack/react-router";
import { LeaderboardPage } from "#/components/routes/leaderboard-page";
import { DEFAULT_LEADERBOARD_METRIC, DEFAULT_LEADERBOARD_SCOPE } from "@compositions/protocol/http";
import { leaderboardInfiniteOptions } from "#/lib/leaderboard";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_protected/leaderboard")({
  loader: async ({ context }) => {
    await context.queryClient.prefetchInfiniteQuery(
      leaderboardInfiniteOptions(
        context.session.user.id,
        DEFAULT_LEADERBOARD_METRIC,
        context.session.user.isGuest ? "global" : DEFAULT_LEADERBOARD_SCOPE,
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
