import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { GAME_HISTORY_PAGE_SIZE, playerHistoryKey, leaderboardKey } from "#/stats/queries";
import { PlayerProfilePage } from "#/stats/player-profile-page";
import { LeaderboardPage } from "#/stats/leaderboard-page";
import {
  leaderboardMetricSchema,
  type LeaderboardPlayer,
  type PlayerGameHistory,
  type PlayerProfile,
} from "@compositions/protocol/http";

const viewerId = "00000000-0000-4000-8000-000000000004";

// In-memory fixtures for /dev-ui?view=elo; no player data is written to the API.
function previewQueryClient(state?: "empty" | "placement") {
  const client = new QueryClient({
    defaultOptions: {
      queries: { refetchOnMount: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
    },
  });
  const players: LeaderboardPlayer[] = [
    ["Alex Morgan", 2348, "grandmaster"],
    ["Sofia Andersson", 2086, "master"],
    ["Emīls Kalniņš", 1874, "diamond"],
    ["Casey Taylor", 1682, "platinum"],
    ["Maya Chen", 1456, "gold"],
    ["Liam Wilson", 1264, "silver"],
    ["Anna Bērziņa", 1068, "bronze"],
  ].map(([name, rating, tier], i) => ({
    playerId: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    rank: i + 1,
    score: Number(rating),
    name: String(name),
    tier: tier as LeaderboardPlayer["tier"],
    imageUrl: "",
    wins: 70 - i * 8,
    gamesPlayed: 100 - i * 7,
    roundsWon: 250 - i * 20,
    pointsInflicted: 6000 - i * 500,
    totalPlaytimeSeconds: 86400 - i * 3600,
  }));
  for (const scope of ["friends", "global"] as const) {
    for (const metric of leaderboardMetricSchema.options) {
      const rows = players.map((player) => ({
        ...player,
        score: {
          elo: player.score,
          wins: player.wins,
          games: player.gamesPlayed,
          rounds: player.roundsWon,
          points: player.pointsInflicted,
          playtime: player.totalPlaytimeSeconds,
        }[metric],
      }));
      client.setQueryData(leaderboardKey(viewerId, metric, scope), {
        pages: [
          {
            metric,
            scope,
            players: state === "empty" ? [] : state === "placement" ? rows.slice(0, 3) : rows,
            placement: state === "empty" ? null : rows[3],
            nextCursor: null,
            reset: false,
          },
        ],
        pageParams: [null],
      });
    }
  }

  for (const mode of ["all", "full", "quick"] as const) {
    const games =
      state === "empty"
        ? []
        : recentGames.filter((game) => mode === "all" || game.gameMode === mode);
    client.setQueryData(playerHistoryKey(viewerId, mode, 1), {
      games,
      page: 1,
      pageSize: GAME_HISTORY_PAGE_SIZE,
      totalItems: games.length,
      totalPages: games.length ? 1 : 0,
    } satisfies PlayerGameHistory);
  }
  return client;
}

const recentGames: PlayerGameHistory["games"] = [true, false, false, true].map((won, index) => ({
  id: "00000000-0000-4000-8000-00000000001" + String(index),
  gameMode: index % 2 === 0 ? "full" : "quick",
  status: index === 2 ? "forfeit" : "completed",
  ranked: index % 2 === 0,
  completedAt: new Date(Date.UTC(2026, 8, 24 - index, 15, 32)).toISOString(),
  placement: won ? 1 : 3,
  playerCount: 4,
  won,
  forfeited: index === 2,
  totalPoints: 42 + index * 32,
  roundsPlayed: index % 2 === 0 ? 4 : 1,
  roundsWon: Number(won),
  playtimeSeconds: index % 2 === 0 ? 3082 : 826,
}));
function previewProfile(empty: boolean): PlayerProfile {
  function statistics(factor: number) {
    const count = empty ? 0 : factor;
    return {
      gamesPlayed: 8 * count,
      gamesWon: 3 * count,
      totalPlacement: 14 * count,
      totalPlaytimeSeconds: 5430 * count,
      roundsPlayed: 22 * count,
      roundsWon: 9 * count,
      compositionsCreated: 41 * count,
      setsCreated: 17 * count,
      runsCreated: 24 * count,
      pointsInflicted: 230 * count,
      penaltyPoints: 98 * count,
      currentGameWinStreak: count,
      longestGameWinStreak: 2 * count,
      currentRoundWinStreak: count,
      longestRoundWinStreak: 2 * count,
    };
  }
  return {
    id: viewerId,
    name: "Casey Taylor",
    imageUrl: "",
    rankedFull: statistics(3),
    quick: statistics(1),
  };
}
export function DevEloUi({
  state,
  view,
}: {
  state?: "empty" | "placement";
  view?: "profile" | "elo";
}) {
  const [client] = useState(() => previewQueryClient(state));
  return (
    <QueryClientProvider client={client}>
      {view === "profile" ? (
        <PlayerProfilePage
          profile={previewProfile(state === "empty")}
          initialHistory={client.getQueryData<PlayerGameHistory>(
            playerHistoryKey(viewerId, "all", 1),
          )!}
        />
      ) : (
        <LeaderboardPage playerId={viewerId} />
      )}
    </QueryClientProvider>
  );
}
