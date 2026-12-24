import { type GameSnapshot } from "@compositions/protocol";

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
