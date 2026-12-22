import { canTakeDiscard, compose, joker, type Card } from "./src";

// Same inputs as the four original server benchmarks. Include a crowded
// opening to exercise search beyond the common one-card path.
const c = (rank: number, suit = 0): Card => ({ rank, suit });
const hand = [
  c(2, 2),
  c(3, 1),
  c(4, 3),
  c(5, 2),
  c(6, 1),
  c(8, 3),
  c(9, 2),
  c(11, 1),
  c(12, 3),
  c(13, 2),
  c(1, 1),
  c(2),
];
const run = compose([c(7), c(8), c(9)])!;
const cases = [
  ["no legal play", hand, c(5, 3), [run], true, false],
  ["opened addition", [c(11), ...hand.slice(0, 11)], c(10), [run], true, true],
  [
    "opening at forty",
    [
      c(13),
      c(13, 1),
      c(13, 2),
      c(2, 3),
      c(3, 2),
      c(4, 1),
      c(5, 3),
      c(6, 2),
      c(7, 1),
      c(8, 3),
      c(9, 2),
      c(11, 1),
    ],
    c(10),
    [run],
    false,
    true,
  ],
  ["joker reclaim", hand, c(6), [compose([c(5), joker, c(7)])!], true, true],
  [
    "dense opening",
    [c(1), c(2), c(3), c(4), c(5), c(6), c(8), c(9), joker, joker, c(10), c(5, 2)],
    c(7),
    [],
    false,
    true,
  ],
] as const;
for (const [name, cards, top, table, opened, expected] of cases) {
  const play = () => canTakeDiscard([...cards], top, [...table], opened);
  if (play() !== expected) throw new Error(name);
  let iterations = 1;
  function sample() {
    let hits = 0;
    const start = Bun.nanoseconds();
    for (let i = 0; i < iterations; i++) hits += Number(play());
    if (hits !== Number(expected) * iterations) throw new Error("Unstable search");
    return Bun.nanoseconds() - start;
  }
  while (sample() < 25e6) iterations *= 2;
  const times = Array.from({ length: 7 }, () => sample() / iterations).sort((a, b) => a - b);
  console.log(name, Math.round(times[3]!), "ns/op (median of 7,", iterations, "iterations)");
}
