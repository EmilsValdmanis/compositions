import { expect, it } from "bun:test";
import { parseCursor } from "@compositions/db";
import { gameStateSchema, newDeck, startGame } from "@compositions/game";

// Deterministic mutations retain the old parser fuzz budgets and reproduce
// the same failures without storing a corpus in the repository.
function* mutations(input: string) {
  let seed = 0xdecade;
  function index(limit: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * limit) / 2 ** 32);
  }
  for (let i = 0; i < 25_000; i++) {
    const start = index(input.length);
    const end = start + index(1 + Math.min(20, input.length - start));
    yield input.slice(0, start) + String.fromCharCode(index(128)) + input.slice(end);
  }
}

it("only accepts cursors scoped to a metric and audience after mutation", () => {
  const cursor = {
    metric: "wins",
    scope: "friends",
    score: 1,
    playerId: "00000000-0000-4000-8000-000000000001",
    revision: "0".repeat(32),
  } as const;
  const raw = Buffer.from(JSON.stringify(cursor)).toString("base64url");
  expect(parseCursor(raw, "wins", "friends")).toEqual(cursor);
  for (const sample of mutations(raw)) {
    const valid = parseCursor(sample, "wins", "friends");
    if (valid) expect(valid).toMatchObject({ metric: "wins", scope: "friends" });
  }
});

it("never restores a game without a valid turn and dealer after mutation", () => {
  const game = startGame(["a", "b"], "full", 0, { dealType: "round_robin", cutSize: 0 }, newDeck());
  expect(gameStateSchema.parse(game)).toEqual(game);
  let decoded = 0;
  for (const sample of mutations(JSON.stringify(game))) {
    let value: unknown;
    try {
      value = JSON.parse(sample);
    } catch {
      continue;
    }
    decoded++;
    const result = gameStateSchema.safeParse(value);
    if (!result.success) continue;
    const { players, turn, dealerIndex } = result.data;
    if (!players[turn.playerIndex] || !players[dealerIndex])
      throw new Error("Restored an invalid seat");
  }
  expect(decoded).toBeGreaterThan(0);
});
