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
    expect(() => parseCommand({ ...cmd, data: { ...cmd.data, card } })).toThrow("invalid_card");
  }
});

it("preserves the localized command errors for invalid payloads", () => {
  expect(() => parseCommand({ type: "play" })).toThrow("missing_data");
  for (const [type, data, code] of [
    ["connect", { sessionId: 42 }, "invalid_data"],
    ["start_game", { dealerIndex: 0, gameMode: "other" }, "invalid_game_mode"],
    ["start_game", { dealerIndex: -1, gameMode: "full" }, "invalid_dealing_order"],
    ["choose_dealing", { dealType: "other" }, "invalid_dealing_type"],
    ["choose_dealing", { dealType: "tap", order: [-1] }, "invalid_dealing_order"],
    ["choose_dealing", { dealType: "tap", cutSize: -1 }, "invalid_cut_size"],
    ["draw", { source: "other" }, "unknown_draw_source"],
    ["discard", { cardIndex: 0 }, "invalid_card"],
    ["play", { compositions: [{ cards: [{}] }], additions: [], reclaims: [] }, "invalid_card"],
    [
      "play",
      {
        compositions: [],
        additions: [],
        reclaims: [{ compositionIndex: 0, jokerIndex: 0, replacementCard: {} }],
      },
      "invalid_card",
    ],
    ["draft_update", { compositions: [{ id: "a", cards: [], insertIndex: -1 }] }, "invalid_draft"],
    ["request_end_game", { kind: "other" }, "unknown_end_request"],
  ] as const) {
    expect(() => parseCommand({ type, data })).toThrow(code);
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
  expect(
    parseGameEvent(
      JSON.stringify({
        type: "draft_update",
        data: {
          playerId: "p2",
          round: 1,
          turnNumber: 3,
          draftCompositions: [{ id: "d1", cards: [{ rank: 5, suit: 1 }] }],
        },
      }),
    ),
  ).toEqual({
    type: "draft_update",
    data: {
      playerId: "p2",
      round: 1,
      turnNumber: 3,
      draftCompositions: [{ id: "d1", cards: [{ rank: 5, suit: 1 }] }],
    },
  });
  expect(
    parseGameEvent(JSON.stringify({ type: "draft_update", data: { playerId: "p2" } })),
  ).toBeNull();
});
