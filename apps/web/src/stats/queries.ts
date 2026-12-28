import {
  DEFAULT_LEADERBOARD_SCOPE,
  type GameHistoryFilter,
  type LeaderboardMetric,
  type LeaderboardScope,
} from "@compositions/protocol/http";

export const GAME_HISTORY_PAGE_SIZE = 10;

export function playerHistoryKey(playerId: string, mode: GameHistoryFilter, page: number) {
  return ["player-game-history", playerId, mode, page];
}

export function leaderboardKey(
  playerId: string,
  metric: LeaderboardMetric,
  scope: LeaderboardScope,
) {
  return ["leaderboard", playerId, metric, scope];
}

export function initialLeaderboardScope(isGuest?: boolean) {
  return isGuest ? "global" : DEFAULT_LEADERBOARD_SCOPE;
}
