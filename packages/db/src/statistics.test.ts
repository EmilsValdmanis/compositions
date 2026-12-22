import { expect, it } from "bun:test";
import { statisticsSchema } from "@compositions/game";
import { ratings, tier } from "./rating";
import { accumulate, emptyCareer } from "./statistics";

it("averages all opponents from pre-game Elo, including ties and the zero floor", () => {
  function calculate(...rows: [number, number][]) {
    return ratings(rows.map(([rating, placement]) => ({ rating, placement })));
  }
  expect(calculate([1000, 1], [1000, 2])).toEqual([1016, 984]);
  expect(calculate([1400, 1], [1000, 2])).toEqual([1403, 997]);
  expect(calculate([1000, 1], [1400, 2])).toEqual([1029, 1371]);
  expect(calculate([1400, 1], [1000, 1])).toEqual([1387, 1013]);
  expect(calculate([1000, 1], [1000, 2], [1000, 3])).toEqual([1016, 1000, 984]);
  expect(calculate([1000, 1], [1000, 2], [1000, 3], [1000, 4])).toEqual([1016, 1005, 995, 984]);
  expect(calculate([1000, 1], [1000, 2], [1000, 2], [1000, 4])).toEqual([1016, 1000, 1000, 984]);
  expect(calculate([0, 2], [0, 1])).toEqual([0, 16]);
  expect(calculate([0, 1], [100000, 2])).toEqual([32, 99968]);
  expect(() => calculate([1000, 2], [1000, 3])).toThrow();
  expect([1199, 1200, 1400, 1600, 1800, 2000, 2200].map(tier)).toEqual([
    "bronze",
    "silver",
    "gold",
    "platinum",
    "diamond",
    "master",
    "grandmaster",
  ]);
});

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
