import { expect, it } from "bun:test";
import { statisticsSchema } from "@compositions/game";
import { accumulate, emptyCareer } from "./career";

it("carries streaks across games and ignores missing openings when tracking records", () => {
  const result = {
    userId: "a",
    totalPoints: 20,
    placement: 1,
    forfeited: false,
    statistics: statisticsSchema.parse({
      roundsPlayed: 2,
      roundsWon: 2,
      currentRoundWinStreak: 2,
      startingRoundWinStreak: 2,
      longestRoundWinStreak: 2,
      largestRoundPenalty: 7,
      turnsTaken: 4,
      fastestOpeningTurn: 3,
    }),
  };
  const first = accumulate(emptyCareer(), result, 20);
  const next = accumulate(first, result, 12);
  expect(next).toMatchObject({
    gamesPlayed: 2,
    gamesWon: 2,
    currentGameWinStreak: 2,
    currentRoundWinStreak: 4,
    longestRoundWinStreak: 4,
    totalPlaytimeSeconds: 32,
    turnsTaken: 8,
    largestRoundPenalty: 7,
    fastestOpeningTurn: 3,
  });
  const last = accumulate(
    next,
    {
      ...result,
      placement: 2,
      forfeited: true,
      statistics: statisticsSchema.parse({
        roundsPlayed: 3,
        roundsWon: 1,
        startingRoundWinStreak: 1,
      }),
    },
    2,
  );
  expect(last).toMatchObject({
    gamesPlayed: 3,
    forfeits: 1,
    currentGameWinStreak: 0,
    longestGameWinStreak: 2,
    currentRoundWinStreak: 0,
    longestRoundWinStreak: 5,
    totalPlacement: 4,
    fastestOpeningTurn: 3,
  });
});
