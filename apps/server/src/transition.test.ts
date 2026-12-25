import { expect, it } from "bun:test";
import {
  compose,
  joker,
  gameOver,
  inProgress,
  newDeck,
  roundOver,
  startGame,
} from "@compositions/game";
import type { GameMode } from "@compositions/protocol";
import {
  gameView,
  newRoom,
  publicRoom,
  resetRoom,
  restoredRoom,
  trackTime,
  type Room,
  type Seat,
} from "./room";
import { join, transition, type RoomCommand } from "./transition";

const online = () => true;
const newSeat = (name: string): Seat => ({
  userId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  playerId: crypto.randomUUID(),
  name,
  imageUrl: "",
});
const [a, b, c, d] = ["Ana", "Bea", "Cai", "Dan"].map(newSeat) as [Seat, Seat, Seat, Seat];

function lobby(...others: Seat[]) {
  return others.reduce(join, newRoom("ABC234", a));
}
function started(mode: GameMode = "full", ...others: Seat[]) {
  const room = lobby(b, ...others);
  // Controlled deal avoids the random instant-win hands.
  const game = startGame(
    room.players.map((p) => p.playerId),
    mode,
    0,
    { dealType: "round_robin", cutSize: 0 },
    newDeck(),
  );
  room.match = { id: crypto.randomUUID(), game, startedAt: 100, playtimeMs: 0 };
  return room;
}
function act(room: Room, seat: Seat, cmd: RoomCommand, now = 100) {
  return transition(room, seat, cmd, online, now).room;
}
const start = { type: "start_game", data: { gameMode: "full", dealerIndex: 0 } } as const;
const choose = { type: "choose_dealing", data: { dealType: "round_robin", cutSize: 4 } } as const;
const leave = { type: "leave_room", data: {} } as const;
const withdraw = { type: "forfeit_game", data: {} } as const;
const propose = { type: "request_end_game", data: { kind: "mutual_end" } } as const;
const vote = (r: Room, approve: boolean) =>
  ({ type: "vote_end_game", data: { proposalId: r.proposal!.id, approve } }) as const;
const report = {
  type: "report_issue",
  data: { description: "  Stuck  ", requestAbort: true },
} as const;

it("requires the host, all players, a valid dealer and the correct chooser", () => {
  const room = lobby(b, c);
  expect(() => act(room, b, start)).toThrow("host_only_start");
  expect(() => act(lobby(), a, start)).toThrow("not_enough_players");
  expect(() => transition(room, a, start, (id) => id !== b.userId)).toThrow("players_disconnected");
  expect(() =>
    act(room, a, { type: "start_game", data: { dealerIndex: 4, gameMode: "full" } }),
  ).toThrow("invalid_dealing_order");
  const pending = act(room, a, start);
  expect(pending.pending?.chooserPlayerId).toBe(c.playerId);
  expect(() => join(pending, d)).toThrow("game_starting");
  expect(() => act(pending, a, choose)).toThrow("deal_chooser_only");
  const dealt = act(pending, c, choose);
  expect(dealt.match!.game.players).toHaveLength(3);
  expect(() => act(dealt, a, start)).toThrow("game_already_started");
  expect(() => act(dealt, a, leave)).toThrow("lobby_only_leave");
});
it("restores a full eight-player game and rejects a ninth seat", () => {
  const others = ["Eve", "Fay", "Gus", "Hal"].map(newSeat);
  expect(() => join(lobby(b, c, d, ...others), newSeat("Ian"))).toThrow("room_full");
  const room = started("quick", c, d, ...others);
  expect(restoredRoom(room.code, room)).toEqual(room);
});
it("invalidates old deal positions when a player leaves and transfers the host", () => {
  const pending = act(lobby(b, c), a, start);
  expect(restoredRoom(pending.code, pending)).toEqual(pending);
  expect(() =>
    restoredRoom(pending.code, {
      ...pending,
      pending: { ...pending.pending, chooserPlayerId: a.playerId },
    }),
  ).toThrow("Inconsistent persisted room");
  const next = act(pending, a, leave);
  expect(next.hostPlayerId).toBe(b.playerId);
  expect(next.pending).toBeUndefined();
  expect(() => act(next, c, choose)).toThrow("no_deal_choice");
  expect(act(next, b, start).pending?.chooserPlayerId).toBe(c.playerId);
  expect(pending.pending).toBeDefined();
});
it("rotates the next round over forfeited seats", () => {
  const room = started("full", c, d);
  room.match!.game.phase = roundOver;
  const next = act(room, b, withdraw);
  const pending = act(next, a, { type: "start_next_round", data: {} });
  expect(pending.pending).toMatchObject({ dealerIndex: 2, chooserIndex: 0 });
  expect(act(pending, a, choose).match?.game.round).toBe(2);
});
it("preserves private hands, shows other players' drafts and clears activity on discard", () => {
  const room = started();
  const drawn = act(room, b, { type: "draw", data: { source: "deck" } });
  const card = drawn.match!.game.players[1]!.hand[0]!;
  const draft: RoomCommand = {
    type: "draft_update",
    data: { compositions: [{ id: "d", cards: [card] }] },
  };
  expect(() => act(drawn, a, { type: "draft_update", data: { compositions: [] } })).toThrow(
    "not_your_turn",
  );
  const preview = act(drawn, b, draft);
  expect(gameView(preview.match!, b.playerId).turnActivity).toBeUndefined();
  expect(gameView(preview.match!, a.playerId).turnActivity?.draftCompositions).toEqual(
    draft.data.compositions,
  );
  expect(gameView(preview.match!).hand).toEqual([]);
  expect(gameView(preview.match!).players[1]?.hand).toBeUndefined();
  expect(JSON.stringify(publicRoom(preview, online, 0))).not.toContain(a.sessionId);
  const after = act(preview, b, { type: "discard", data: { cardIndex: 0, card } });
  expect(after.match?.activity).toBeUndefined();
  expect(drawn.match?.game.players[1]?.hand).toHaveLength(13);
  expect(restoredRoom(preview.code, JSON.parse(JSON.stringify(preview))).match?.activity).toEqual(
    preview.match!.activity,
  );
  expect(() => restoredRoom(preview.code, { ...preview, players: [b, a] })).toThrow();
});
it("counts online playtime with a 15-minute idle cap and no downtime", () => {
  const active = trackTime(started(), online, 100);
  const offline = trackTime(active, () => false, 1900);
  expect(offline.match!.playtimeMs).toBe(1800);
  const resumed = trackTime(offline, online, 99000);
  expect(trackTime(resumed, online, 2_000_000).match!.playtimeMs).toBe(901800);
  expect(restoredRoom(resumed.code, resumed).match!.activeSince).toBeUndefined();
});
it("validates a private report, rate limits repeats and ends on unanimous approval", () => {
  const room = started("full", c);
  const { room: asked, report: record } = transition(room, b, report, online, 100);
  expect(record?.description).toBe("Stuck");
  expect(asked.proposal?.reportId).toBe(record?.id);
  expect(publicRoom(asked, online, 0, 100).endProposal).not.toHaveProperty("reportId");
  expect(() => act(asked, b, report)).toThrow("rate_limit_exceeded");
  expect(() => act(asked, c, propose)).toThrow("end_request_active");
  const agreed = act(asked, a, vote(asked, true));
  expect(agreed.match!.game.phase).toBe(inProgress);
  const done = act(agreed, c, vote(asked, true));
  expect(done.match!.game.phase).toBe(gameOver);
  expect(done.match!.game.roundWinnerIndex).toBe(-1);
  expect(done.conclusion).toEqual({ kind: "technical_abort", reportId: record?.id });
  expect(resetRoom(done).match).toBeUndefined();
});
it("handles rejection and expiry, then resolves the remaining electorate after a forfeit", () => {
  const asked = act(started("full", c), b, propose);
  const rejected = act(asked, a, vote(asked, false));
  expect(() => act(rejected, a, propose, 1000)).toThrow("end_request_cooldown");
  expect(() => act(asked, a, vote(asked, true), 91000)).toThrow("end_request_not_found");
  expect(() => act(asked, a, propose, 91000)).toThrow("end_request_cooldown");
  const renewed = act(asked, b, propose, 121000);
  const agreed = act(renewed, c, vote(renewed, true), 121001);
  const done = act(agreed, a, withdraw, 121002);
  expect(done.conclusion?.kind).toBe("mutual_end");
  expect(done.hostPlayerId).toBe(b.playerId);
  expect(resetRoom(done).players).toEqual([b, c]);
});
it("clears a departed proposer's vote and ends on the last forfeit", () => {
  const room = act(started("full", c), a, propose);
  const next = act(room, a, withdraw);
  expect(next.proposal).toBeUndefined();
  const done = act(next, c, withdraw);
  expect(done.conclusion).toEqual({ kind: "forfeit", winnerPlayerId: b.playerId });
  expect(resetRoom(done).players).toEqual([b]);
});

it("keeps the original table baseline and highlights a reclaim, addition and new set", () => {
  const room = started();
  const game = room.match!.game;
  const c = (rank: number, suit = 0) => ({ rank, suit });
  const run = compose([c(3), joker, c(5)])!;
  const kings = [c(13), c(13, 1), c(13, 2)];
  game.activeCompositions = [run];
  game.players[1]!.hand = [...kings, c(4), c(6), c(7)];
  const drawn = act(room, b, { type: "draw", data: { source: "deck" } });
  const opened = act(drawn, b, {
    type: "play",
    data: {
      compositions: [{ cards: kings }],
      reclaims: [{ compositionIndex: 0, jokerIndex: 1, replacementCard: c(4) }],
      additions: [{ compositionIndex: 0, insertIndex: 3, cards: [c(6)] }],
    },
  });
  const extra = act(opened, b, {
    type: "play",
    data: {
      compositions: [],
      reclaims: [],
      additions: [{ compositionIndex: 0, insertIndex: 4, cards: [c(7)] }],
    },
  });
  const activity = gameView(extra.match!, a.playerId).turnActivity!;
  expect(activity.baselineCompositions).toEqual([run]);
  expect(
    activity.compositionActivities?.find((group) => group.tableIndex === 0)?.cardActivities,
  ).toMatchObject({
    1: { kind: "joker_reclaim" },
    3: { kind: "addition" },
    4: { kind: "addition" },
  });
  expect(activity.compositionActivities?.find((group) => group.tableIndex === 1)).toMatchObject({
    kind: "new_composition",
    playerId: b.playerId,
  });
  expect(
    opened.match!.activity?.compositionActivities?.find((group) => group.tableIndex === 0)
      ?.cardActivities?.[4],
  ).toBeUndefined();
  expect(() =>
    act(extra, b, { type: "draft_update", data: { compositions: [{ id: "", cards: [] }] } }),
  ).toThrow("invalid_draft");
});
it("expires emotes without leaking them into later snapshots and rejects inactive players", () => {
  const room = started("full", c);
  const sent = act(room, b, { type: "send_emote", data: { emoji: "👋" } }, 10);
  expect(publicRoom(sent, online, 0, 20).players[1]?.activeEmote?.emoji).toBe("👋");
  expect(publicRoom(sent, online, 0, 4010).players[1]?.activeEmote).toBeUndefined();
  expect(() => act(room, b, { type: "send_emote", data: { emoji: "custom" } })).toThrow(
    "unknown_emote",
  );
  expect(() => act(act(sent, b, withdraw), b, propose)).toThrow("player_inactive");
});

it("authorizes a replay only for the same seats and game, with a rotating dealer", () => {
  const asking = act(started("quick"), a, propose);
  const completed = act(asking, b, vote(asking, true));
  const table = resetRoom(completed);
  const gameId = completed.match!.id;
  expect(table.rematch).toEqual({ gameId, gameMode: "quick", dealerIndex: 1, readyPlayerIds: [] });
  const ready = { type: "set_rematch", data: { gameId, ready: true } } as const;
  const offered = act(table, b, ready);
  expect(act(offered, b, ready)).toEqual(offered);
  expect(table.rematch?.readyPlayerIds).toEqual([]);
  expect(restoredRoom(table.code, offered)).toEqual(offered);
  expect(
    act(offered, b, { ...ready, data: { gameId, ready: false } }).rematch?.readyPlayerIds,
  ).toEqual([]);
  expect(() => transition(offered, a, ready, () => false)).toThrow("players_disconnected");
  expect(() =>
    act(offered, a, { ...ready, data: { gameId: crypto.randomUUID(), ready: true } }),
  ).toThrow("rematch_expired");
  expect(join(offered, c).rematch).toBeUndefined();
  expect(act(offered, b, leave).rematch).toBeUndefined();
  expect(act(offered, a, start).rematch).toBeUndefined();
  const next = act(offered, a, ready);
  expect(next.rematch).toBeUndefined();
  expect(next.pending).toMatchObject({ dealerIndex: 1, chooserIndex: 0, gameMode: "quick" });
  expect(() => act(next, b, ready)).toThrow("rematch_expired");
  expect(() =>
    restoredRoom(table.code, {
      ...offered,
      rematch: { ...offered.rematch, readyPlayerIds: [c.playerId] },
    }),
  ).toThrow("Inconsistent");
});
it("keeps a guest table unranked and strips guest account IDs from public snapshots", () => {
  const mixed = lobby({ ...b, isGuest: true });
  expect(() => act(mixed, a, start)).toThrow("guest_quick_only");
  expect(() =>
    restoredRoom(mixed.code, { ...mixed, pending: act(lobby(b), a, start).pending }),
  ).toThrow("Inconsistent");
  expect(publicRoom(mixed, online, 0).players[1]?.userId).toBeUndefined();
  expect(publicRoom(mixed, online, 0).gameMode).toBe("quick");
  expect(
    act(mixed, a, { ...start, data: { ...start.data, gameMode: "quick" } }).pending?.gameMode,
  ).toBe("quick");
});

it("keeps ranked rematches ranked and skips the forfeited next dealer", () => {
  const original = started("full", c, d);
  const withoutNext = act(original, b, withdraw);
  const requested = act(withoutNext, a, propose);
  const approved = act(requested, c, vote(requested, true));
  const finished = act(approved, d, vote(approved, true));
  const table = resetRoom(finished);
  expect(table.players).toEqual([a, c, d]);
  expect(table.rematch?.dealerIndex).toBe(1);
  const ready = { type: "set_rematch", data: { gameId: original.match!.id, ready: true } } as const;
  expect(() => act(table, b, ready)).toThrow("player_inactive");
  const two = act(act(table, c, ready), a, ready);
  expect(two.pending).toBeUndefined();
  expect(two.rematch?.readyPlayerIds).toEqual([c.playerId, a.playerId]);
  const next = act(two, d, ready);
  expect(next.pending).toEqual({
    chooserIndex: 0,
    chooserPlayerId: a.playerId,
    dealerIndex: 1,
    gameMode: "full",
  });
  const replay = act(next, a, choose);
  expect(replay.match?.id).not.toBe(original.match!.id);
  expect(replay.match?.game.players.map((p) => p.id)).toEqual([a.playerId, c.playerId, d.playerId]);
  expect(replay.match?.game.gameMode).toBe("full");
  expect(replay.match?.game.dealerIndex).toBe(1);
  expect(replay.match?.game.round).toBe(1);
});
