import { compose, joker, type Card } from "./src";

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
const twoSuits = [0, 1];
const straight = (start: number, suit: number) =>
  compose([c(start, suit), c(start + 1, suit), c(start + 2, suit)])!;
const lowSet = (rank: number, offset: number) =>
  compose([0, 1, 2].map((n) => c(rank, n + offset)))!;

export const pickups = [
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
  [
    "four reclaimable jokers, no own group",
    twoSuits.flatMap((s) => [3, 5, 7, 9, 11, 13].map((rank) => c(rank, s))),
    c(1, 2),
    [
      ...twoSuits.map((s) => compose([c(2, s), joker, c(4, s), joker, c(6, s)])!),
      straight(6, 0),
      straight(6, 1),
      straight(10, 0),
      straight(10, 1),
      straight(2, 2),
      straight(2, 2),
    ],
    false,
    false,
  ],
  [
    "duplicate low cards below forty",
    [0, 1, 2, 3].flatMap((s) => [c(2, s), c(2, s), c(3, s)]),
    c(3, 2),
    [
      ...twoSuits.map((s) => compose([c(1, s), joker, c(3, s)])!),
      lowSet(4, 0),
      lowSet(4, 1),
      lowSet(5, 0),
      lowSet(5, 1),
    ],
    false,
    false,
  ],
  [
    "adding a low card reduces the value of an all-joker set",
    [c(10), c(10, 1), c(10, 2), c(8, 3)],
    c(2, 2),
    [compose([joker, joker, joker])!],
    false,
    false,
  ],
] as const;
