import type { AdminAnalytics } from "@compositions/protocol/http";
import { queryOptions } from "@tanstack/react-query";
import { shiftCalendarDate } from "#/lib/admin-analytics-date";
import { AdminAnalyticsDashboard } from "./admin-analytics-dashboard";

// Exercise the real date picker and charts without reading an admin account.
function previewPeriod({ from, to }: Pick<AdminAnalytics, "from" | "to">): AdminAnalytics {
  const count = 1 + (Date.parse(to) - Date.parse(from)) / 86_400_000;
  const points = Array.from({ length: count }, (_, index) => {
    const completed = 7 + ((index * 7) % 11);
    const returningPlayers = 4 + ((index * 3) % 9);
    const newPlayers = 2 + (index % 4);
    const activePlayers = returningPlayers + newPlayers;
    const forfeit = index % 3;
    const mutualEnd = index % 5 === 1 ? 1 : 0;
    const technicalAbort = index % 8 === 0 ? 1 : 0;
    const games = completed + forfeit + mutualEnd + technicalAbort;
    return {
      date: shiftCalendarDate(from, index),
      games,
      activePlayers,
      newPlayers,
      returningPlayers,
      completed,
      forfeit,
      mutualEnd,
      technicalAbort,
      abandoned: 0,
      inProgress: 0,
      bugReports: index % 5,
      bugsResolved: (index + 2) % 5,
    };
  });
  const sum = (field: "games" | "completed" | "bugReports" | "bugsResolved" | "newPlayers") =>
    points.reduce((total, row) => total + row[field], 0);
  const games = sum("games");
  const current = {
    games,
    activePlayers: sum("newPlayers") + 12,
    activePlaytimeSeconds: games * 700,
    healthyFinishRate: sum("completed") / games,
    bugReports: sum("bugReports"),
    bugsResolved: sum("bugsResolved"),
    medianBugResolutionSeconds: 2460,
  };
  return { from, to, points, current, previous: current };
}

export function DevAnalyticsUi() {
  return (
    <section className="admin-page">
      <AdminAnalyticsDashboard
        getOptions={(range) =>
          queryOptions({
            queryKey: ["dev-analytics", range.from, range.to],
            queryFn: async () => previewPeriod(range),
            staleTime: Infinity,
          })
        }
      />
    </section>
  );
}
