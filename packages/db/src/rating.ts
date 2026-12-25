import { MAX_PLAYERS } from "@compositions/protocol";

// Increment the version when changing Elo parameters or the calculation.
// Each game keeps its version and pre-game ratings for auditing.
export const ratingRules = { version: "elo-v1", initial: 1000, k: 32, scale: 400 } as const;

const tiers = [
  [2200, "grandmaster"],
  [2000, "master"],
  [1800, "diamond"],
  [1600, "platinum"],
  [1400, "gold"],
  [1200, "silver"],
] as const;
export function tier(score: number) {
  return tiers.find(([min]) => score >= min)?.[1] ?? "bronze";
}

export function ratings(players: readonly { rating: number; placement: number }[]) {
  const { k, scale } = ratingRules;
  if (
    players.length < 2 ||
    players.length > MAX_PLAYERS ||
    players.some(
      (p) =>
        !Number.isSafeInteger(p.rating) ||
        p.rating < 0 ||
        !Number.isInteger(p.placement) ||
        p.placement < 1 ||
        p.placement > players.length,
    )
  )
    throw new Error("Invalid Elo results");
  return players.map(({ rating, placement }, i) => {
    let change = 0;
    for (const [j, other] of players.entries()) {
      if (i === j) continue;
      const actual = placement === other.placement ? 0.5 : Number(placement < other.placement);
      const expected = 1 / (1 + 10 ** ((other.rating - rating) / scale));
      change += actual - expected;
    }
    const delta = (change * k) / (players.length - 1);
    // Round halves away from zero, including losses.
    return Math.max(0, rating + Math.sign(delta) * Math.round(Math.abs(delta)));
  });
}
