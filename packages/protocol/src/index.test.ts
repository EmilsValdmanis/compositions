import { expect, it } from "bun:test";
import { isSocialAction, parseCommand, parseGameEvent } from "./index";

it("matches each command to its payload and rejects missing, malformed and inherited actions", () => {
  const cmd = {
    type: "discard" as const,
    requestId: "req",
    data: { cardIndex: 2, card: { rank: 1, suit: 0 } },
  };
  expect(parseCommand(cmd)).toEqual(cmd);
  expect(isSocialAction("send_friend_request")).toBe(true);
  expect(isSocialAction("constructor")).toBe(false);
  expect(isSocialAction(undefined)).toBe(false);
  for (const payload of [
    {},
    { type: "play" },
    null,
    { type: "toString", data: {} },
    { ...cmd, type: "play" },
    { ...cmd, data: { cardIndex: -1, card: {} } },
  ]) {
    expect(() => parseCommand(payload)).toThrow();
  }
  for (const card of [
    {},
    { rank: 0, suit: 2 },
    { rank: 8, suit: 4 },
    { rank: 8, suit: 1, isJoker: true },
    { isJoker: false },
  ]) {
    expect(() => parseCommand({ ...cmd, data: { ...cmd.data, card } })).toThrow("invalid_data");
  }
});

it("validates server payloads before state updates", () => {
  expect(parseGameEvent("}")).toBeNull();
  expect(parseGameEvent(null)).toBeNull();
  expect(
    parseGameEvent(JSON.stringify({ type: "game_state", data: { game: { players: [] } } })),
  ).toBeNull();
  expect(
    parseGameEvent(JSON.stringify({ type: "action_result", data: { ok: "true" } })),
  ).toBeNull();
  expect(parseGameEvent(JSON.stringify({ type: "constructor" }))).toEqual({
    type: "error",
    data: { code: "unknown_message_type" },
  });
});
