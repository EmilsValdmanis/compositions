import type { GameSnapshot, RoomSnapshot, PlayerSnapshot } from "@compositions/protocol";

export function playersForResults(resultRoom: RoomSnapshot | null, liveRoom: RoomSnapshot | null) {
  if (resultRoom && liveRoom?.code === resultRoom.code) {
    // A seat can leave or be filled by someone new while others read the
    // scores. Keep the participants and seat numbers of the completed game.
    return resultRoom.players.map((player) => {
      const live = liveRoom.players.find((p) => p.playerId === player.playerId);
      return {
        ...player,
        connected: live?.connected ?? false,
        activeEmote: live?.activeEmote,
      };
    });
  }

  return resultRoom?.players ?? [];
}

export type ResultScorePhase = "previous" | "round" | "adjusted";

export function resultScoreState(
  player: Pick<
    GameSnapshot["players"][number],
    "pointsGained" | "totalPoints" | "unadjustedTotalPoints"
  >,
  phase: ResultScorePhase,
) {
  const unadjustedTotal = player.unadjustedTotalPoints ?? player.totalPoints;
  const previousTotal = Math.max(0, unadjustedTotal - player.pointsGained);
  const isOverHundred = unadjustedTotal > 100;
  const hasAdjustment = isOverHundred && unadjustedTotal !== player.totalPoints;

  return {
    displayedTotal:
      phase === "previous"
        ? previousTotal
        : phase === "round"
          ? unadjustedTotal
          : player.totalPoints,
    displayedGained: phase === "previous" ? 0 : player.pointsGained,
    isOverHundred,
    hasAdjustment,
    isShowingOverHundred: hasAdjustment && phase === "round",
    isShowingAdjustment: hasAdjustment && phase === "adjusted",
    unadjustedTotal,
  };
}

export function rankingRows(
  game: GameSnapshot,
  players: PlayerSnapshot[],
  phase: ResultScorePhase = "adjusted",
) {
  const roundWinnerPlayerId = game.players[game.roundWinnerIndex]?.playerId;

  return game.players
    .toSorted((left, right) => {
      const pointsDifference =
        resultScoreState(left, phase).displayedTotal -
        resultScoreState(right, phase).displayedTotal;

      if (pointsDifference !== 0) return pointsDifference;
      return (
        (players.find((player) => player.playerId === left.playerId)?.seat ?? 0) -
        (players.find((player) => player.playerId === right.playerId)?.seat ?? 0)
      );
    })
    .map((playerState, index) => ({
      rank: index + 1,
      player: players.find((player) => player.playerId === playerState.playerId) ?? null,
      playerState,
      isRoundWinner: playerState.playerId === roundWinnerPlayerId,
    }));
}

export type RankingRow = ReturnType<typeof rankingRows>[number];
