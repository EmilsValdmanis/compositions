// @vitest-environment jsdom
import { expect, it, vi } from "bun:test";

it("trims old room orders on load and keeps a revisited room when a new one is added", async () => {
  const key = "compositions.game-hand-order:v1";
  const rooms = Array.from({ length: 22 }, (_, i) => `room${i}:player`);
  const orders = Object.fromEntries(rooms.map((room) => [room, ["4-1-1"]]));
  localStorage.setItem(key, JSON.stringify({ orders }));
  vi.resetModules();
  const { setPersistedHandOrder } = await import("./hand-order-store");
  const saved = () => Object.keys(JSON.parse(localStorage.getItem(key)!).orders);
  expect(saved()).toEqual(rooms.slice(2));
  setPersistedHandOrder("room2:player", ["4-1-1"]);
  setPersistedHandOrder("new:player", ["6-1-1"]);
  expect(saved()).toEqual([...rooms.slice(4), "room2:player", "new:player"]);
});
