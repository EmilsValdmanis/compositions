import { canTakeDiscard } from "./src";
import { pickups } from "./pickup-fixtures";

for (const [name, cards, top, table, opened, expected] of pickups) {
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
