import { statisticsSchema, type Player } from "@compositions/game";

const counters = statisticsSchema.omit({
  lastScoredRound: true,
  lastRecordedRound: true,
  forfeitOrder: true,
  roundStreakBroken: true,
  startingRoundWinStreak: true,
});

export function emptyCareer() {
  return {
    ...counters.parse({}),
    gamesPlayed: 0,
    gamesWon: 0,
    totalPlacement: 0,
    totalPlaytimeSeconds: 0,
    forfeits: 0,
    currentGameWinStreak: 0,
    longestGameWinStreak: 0,
  };
}
export type Career = ReturnType<typeof emptyCareer>;

type Result = Pick<Player, "statistics" | "forfeited" | "totalPoints"> & {
  userId: string;
  placement: number;
};

export function accumulate(
  previous: Career,
  { statistics: s, placement, forfeited }: Result,
  seconds: number,
): Career {
  const wins = Number(placement === 1);
  const gameStreak = wins ? previous.currentGameWinStreak + 1 : 0;
  const roundStreak =
    s.currentRoundWinStreak > 0 && s.roundsWon === s.roundsPlayed
      ? previous.currentRoundWinStreak + s.currentRoundWinStreak
      : s.currentRoundWinStreak;
  const totals = counters.parse(s);
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += previous[key];
  const fastest = Math.min(
    previous.fastestOpeningTurn || Infinity,
    s.fastestOpeningTurn || Infinity,
  );
  return {
    ...totals,
    gamesPlayed: previous.gamesPlayed + 1,
    gamesWon: previous.gamesWon + wins,
    totalPlacement: previous.totalPlacement + placement,
    totalPlaytimeSeconds: previous.totalPlaytimeSeconds + seconds,
    forfeits: previous.forfeits + Number(forfeited),
    largestRoundPenalty: Math.max(previous.largestRoundPenalty, s.largestRoundPenalty),
    largestRoundPointsInflicted: Math.max(
      previous.largestRoundPointsInflicted,
      s.largestRoundPointsInflicted,
    ),
    mostCardsRemaining: Math.max(previous.mostCardsRemaining, s.mostCardsRemaining),
    fastestOpeningTurn: fastest === Infinity ? 0 : fastest,
    currentGameWinStreak: gameStreak,
    longestGameWinStreak: Math.max(previous.longestGameWinStreak, gameStreak),
    currentRoundWinStreak: roundStreak,
    longestRoundWinStreak: Math.max(
      previous.longestRoundWinStreak,
      s.longestRoundWinStreak,
      previous.currentRoundWinStreak + s.startingRoundWinStreak,
    ),
  };
}
