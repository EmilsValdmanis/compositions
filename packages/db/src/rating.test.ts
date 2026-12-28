import { expect, it } from "bun:test";
import { ratings, tier } from "./rating";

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
