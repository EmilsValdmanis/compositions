import { afterEach, beforeEach, expect, it, spyOn, vi } from "bun:test";
import { eq } from "drizzle-orm";
import { connect, gameHistory, requestFriend, respondFriend, schema } from "@compositions/db";
import { keyedCards } from "@compositions/game";
import type { CardSnapshot, Command } from "@compositions/protocol";
import { Audience } from "../src/audience";
import { newRoom } from "../src/room";
import { Rooms } from "../src/rooms";
import { Lobby } from "../src/lobby";
import { Limits } from "../src/limits";
import { Sockets, type Connection } from "../src/sockets";
import { serve } from "../src/server";
import { Client } from "./client";
import { isolatedDatabase } from "./fixture";

const { config, db, login, auth } = isolatedDatabase();
let server: Awaited<ReturnType<typeof serve>>;
let errors: unknown[];
const report = (error: unknown) => {
  errors.push(error);
};
const url = () => `ws://127.0.0.1:${server.port}/ws`;
const open = (cookie: string) => Client.open(url(), cookie, config.FRONTEND_URL);

beforeEach(async () => {
  errors = [];
  // Leave the test deck ordered so the opening hand cannot randomly win.
  spyOn(Math, "random").mockReturnValue(0.9999);
  server = await serve(config, db, report);
});
afterEach(async () => {
  await server.stop();
  spyOn(Math, "random").mockRestore();
  expect(errors).toEqual([]);
});

async function player(name: string) {
  const identity = await login(name);
  const client = await open(identity.cookie);
  const seat = await client.connect();
  await client.next("social_state");
  return { ...identity, ...seat, client };
}

async function readyForRound(
  seats: Awaited<ReturnType<typeof player>>[],
  gameId: string,
  round: number,
) {
  for (const [index, seat] of seats.entries()) {
    seat.client.send({ type: "set_next_round_ready", data: { gameId, round, ready: true } });
    await seat.client.next(
      "action_result",
      (d) => d.action === "set_next_round_ready" && d.playerId === seat.playerId,
    );
    if (index < seats.length - 1) {
      const { room } = await seats[0]!.client.next(
        "room_state",
        (d) => d.room.nextRound?.readyPlayerIds.length === index + 1,
      );
      expect(room.pendingDealChoice).toBeUndefined();
      expect(room.nextRound?.readyPlayerIds).toContain(seat.playerId);
    }
  }
}

async function start() {
  const host = await player("Host");
  const guest = await player("Guest");
  host.client.send({ type: "create_room", data: {} });
  const { room } = await host.client.next("room_state");
  guest.client.send({ type: "join_room", data: { roomCode: " " + room.code.toLowerCase() + " " } });
  await host.client.next("room_state", (data) => data.room.players.length === 2);
  guest.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "full" } });
  expect((await guest.client.next("error")).code).toBe("host_only_start");
  host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "full" } });
  const pending = await guest.client.next("room_state", (data) => !!data.room.pendingDealChoice);
  expect(pending.room.pendingDealChoice?.chooserPlayerId).toBe(guest.playerId);
  guest.client.send({ type: "choose_dealing", data: { dealType: "round_robin", cutSize: 0 } });
  const a = await host.client.next("game_state"),
    b = await guest.client.next("game_state");
  expect(a.game?.phase).toBe(1);
  expect(a.game?.hand).toHaveLength(12);
  expect(a.game?.players[1]?.hand).toBeUndefined();
  expect(b.game?.turn.playerId).toBe(guest.playerId);
  expect(b.game?.hand).toHaveLength(12);
  return { host, guest, code: room.code };
}

it("enforces origins, connect order, signed sessions and live revocation", async () => {
  await expect(Client.open(url(), "", "https://other.test")).rejects.toThrow("Upgrade failed");
  const anonymous = await open("");
  anonymous.send({ type: "create_room", data: {} });
  expect((await anonymous.next("error")).code).toBe("connect_first");
  anonymous.send({ type: "connect", data: {} });
  expect((await anonymous.next("error")).code).toBe("auth_required");
  expect((await anonymous.closed).code).toBe(1008);
  const { cookie, client } = await player("Ana");
  const response = await fetch(`http://127.0.0.1:${server.port}/auth/logout`, {
    method: "POST",
    headers: { cookie, origin: config.FRONTEND_URL },
  });
  expect(response.status).toBe(204);
  expect((await client.closed).code).toBe(1008);
  const expired = await player("Bea");
  await db.delete(schema.session).where(eq(schema.session.id, expired.session.id));
  expired.client.send({ type: "create_room", data: {} });
  expect((await expired.client.next("error")).code).toBe("auth_required");
  expect((await expired.client.closed).code).toBe(1008);
});

it("serializes frames, keeps seat ownership on reconnect, restores a drawn hand and commits a forfeit", async () => {
  const { host, guest, code } = await start();
  host.client.send({ type: "draw", data: { source: "deck" } });
  expect((await host.client.next("error")).code).toBe("not_your_turn");
  const draw = { type: "draw", data: { source: "deck" } } as const;
  guest.client.send(draw);
  guest.client.send(draw);
  const drawn = await guest.client.next("game_state");
  expect(drawn.game?.hand).toHaveLength(13);
  expect((await guest.client.next("error")).code).toBe("already_drew");
  expect(await guest.client.next("action_result", (d) => d.action === "draw")).toMatchObject({
    ok: true,
    playerId: guest.playerId,
  });
  const replacement = await open(guest.cookie);
  expect(await replacement.connect(host.sessionId)).toEqual({
    sessionId: guest.sessionId,
    playerId: guest.playerId,
  });
  expect((await replacement.next("game_state")).game?.hand).toEqual(drawn.game!.hand);
  guest.client.send({ type: "forfeit_game", requestId: "stale", data: {} });
  expect(await guest.client.next("error")).toMatchObject({
    code: "session_not_found",
    requestId: "stale",
  });
  guest.client.socket.close();
  await server.stop();
  server = await serve(config, db, report);
  const returning = await open(guest.cookie);
  expect((await returning.connect()).playerId).toBe(guest.playerId);
  const loaded = await returning.next("game_state");
  expect(loaded.room?.code).toBe(code);
  expect(loaded.game?.hand).toEqual(drawn.game!.hand);
  expect(loaded.game?.turn.hasDrawn).toBe(true);
  const other = await open(host.cookie);
  expect((await other.connect()).playerId).toBe(host.playerId);
  expect((await other.next("game_state")).game?.players[1]?.hand).toBeUndefined();
  returning.send({
    type: "discard",
    requestId: "play1",
    data: { cardIndex: 0, card: loaded.game!.hand[0]! },
  });
  expect(await returning.next("action_result")).toMatchObject({
    requestId: "play1",
    action: "discard",
    ok: true,
  });
  expect((await other.next("game_state")).game?.turn.playerId).toBe(host.playerId);
  returning.send({ type: "forfeit_game", data: {}, requestId: "resign" });
  expect((await other.next("game_state", (d) => d.game?.phase === 3)).room?.conclusion?.kind).toBe(
    "forfeit",
  );
  expect(
    (await other.next("room_state", (d) => d.room.phase === "lobby")).room.players,
  ).toHaveLength(1);
  await returning.next("left_room");
  expect(
    (await gameHistory(db, host.user.id, "full", { page: 1, pageSize: 5 }))?.games[0],
  ).toMatchObject({ won: true, status: "forfeit" });
});

it("plays a four-player match through two tapped deals, scoring, Elo and lobby reset", async () => {
  const [host, winner, third, fourth] = await Promise.all([
    player("Dealer"),
    player("Winner"),
    player("Third"),
    player("Fourth"),
  ]);
  const seats = [host, winner, third, fourth];
  host.client.send({ type: "create_room", data: {} });
  const { room } = await host.client.next("room_state");
  for (const seat of [winner, third, fourth]) {
    seat.client.send({ type: "join_room", data: { roomCode: room.code } });
    await seat.client.next("room_state");
  }
  await winner.client.next("room_state", (d) => d.room.players.length === 4);
  host.client.send({ type: "set_game_mode", data: { gameMode: "quick" } });
  await winner.client.next("room_state", (d) => d.room.gameMode === "quick");
  host.client.send({ type: "set_game_mode", data: { gameMode: "full" } });
  let gameId = "";
  for (const round of [1, 2]) {
    const chooser = round === 1 ? fourth : host;
    if (round === 1) {
      host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "full" } });
    } else {
      await readyForRound(seats, gameId, round - 1);
    }
    const pending = await chooser.client.next(
      "room_state",
      (d) => d.room.pendingDealChoice?.chooserPlayerId === chooser.playerId,
    );
    expect(pending.room.pendingDealChoice?.dealerIndex).toBe(round - 1);
    expect(pending.room.gameMode).toBe("full");
    // The ordered deck and cut leave seat 1 two runs, 9-K and A-7.
    chooser.client.send({
      type: "choose_dealing",
      data: { dealType: "tap", cutSize: 8, order: [1, 0, 2, 3] },
    });
    let hostHand: CardSnapshot[] = [];
    for (const seat of seats) {
      const { game } = await seat.client.next("game_state", (d) => d.game?.round === round);
      expect(game?.turn.playerIndex).toBe(round);
      expect(game?.hand).toHaveLength(12);
      if (seat === host) hostHand = game!.hand;
    }
    if (round === 1) {
      const order = keyedCards(hostHand)
        .map((entry) => entry.key)
        .reverse();
      host.client.send({ type: "set_hand_order", data: { round, order } });
      // An emote on the same connection confirms the private update was processed.
      host.client.send({ type: "send_emote", data: { emoji: "👋" } });
      await winner.client.next("room_state", (d) => !!d.room.players[0]?.activeEmote);
    }
    for (const seat of round === 1 ? [winner] : [third, fourth, host, winner]) {
      seat.client.send({ type: "draw", data: { source: "deck" } });
      const { game } = await seat.client.next(
        "game_state",
        (d) => d.game?.turn.playerId === seat.playerId && d.game.turn.hasDrawn,
      );
      const hand = game!.hand;
      const discard = { cardIndex: 12, card: hand[12]! };
      seat.client.send(
        seat === winner
          ? {
              type: "play_and_discard",
              data: {
                ...discard,
                compositions: [{ cards: hand.slice(0, 5) }, { cards: hand.slice(5, 12) }],
                additions: [],
                reclaims: [],
              },
            }
          : { type: "discard", data: discard },
      );
      await seat.client.next(
        "action_result",
        (d) => d.playerId === seat.playerId && d.action !== "draw",
      );
    }
    for (const seat of seats) {
      const { game, room: results } = await seat.client.next(
        "game_state",
        (d) => d.game?.phase === (round === 1 ? 2 : 3),
      );
      if (round === 1) gameId = results!.nextRound!.gameId;
      expect(game?.players[0]?.hand).toEqual(round === 1 ? hostHand.toReversed() : hostHand);
      expect(game?.roundWinnerIndex).toBe(1);
      expect(game?.players.map((p) => p.totalPoints)).toEqual(
        round === 1 ? [87, 0, 88, 88] : [174, 0, 176, 210],
      );
    }
  }
  const reset = await winner.client.next(
    "room_state",
    (d) => d.room.phase === "lobby" && d.room.players.length === 4 && !d.room.pendingDealChoice,
  );
  expect(reset.room.code).toBe(room.code);
  const history = await gameHistory(db, winner.user.id, "full", { page: 1, pageSize: 5 });
  expect(history?.games).toMatchObject([
    { ranked: true, won: true, roundsPlayed: 2, roundsWon: 2, playerCount: 4 },
  ]);
  const ratings = await db
    .select()
    .from(schema.ratingChanges)
    .where(eq(schema.ratingChanges.gameId, history!.games[0]!.id));
  expect(ratings).toHaveLength(4);
  expect(ratings.find((r) => r.userId === winner.user.id)?.ratingAfter).toBe(1016);
});

it("counts ranked games across a unanimous rematch without counting individual rounds", async () => {
  const host = await player("Host");
  host.client.send({ type: "create_room", data: {} });
  const { room } = await host.client.next("room_state");
  const seats = [host];
  const join = { type: "join_room", data: { roomCode: room.code } } as const;
  for (let i = 1; i < 8; i++) {
    const seat = await player("Player " + i);
    seat.client.send(join);
    await seat.client.next("room_state");
    seats.push(seat);
  }
  const ninth = await player("Ninth");
  ninth.client.send(join);
  expect((await ninth.client.next("error")).code).toBe("room_full");

  // With the ordered test deck, the first packet is twelve cards of one suit.
  const winner = seats[7]!;
  const deal: Command = {
    type: "choose_dealing",
    data: { dealType: "tap", cutSize: 0, order: [7, 6, 5, 4, 3, 2, 1, 0] },
  };
  let gameId = "";
  for (const round of [1, 2]) {
    const chooser = round === 1 ? winner : host;
    if (round === 1) {
      host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "full" } });
    } else {
      await readyForRound(seats, gameId, round - 1);
    }
    await chooser.client.next(
      "room_state",
      (d) => d.room.pendingDealChoice?.chooserPlayerId === chooser.playerId,
    );
    chooser.client.send(deal);
    const { game, room: results } = await host.client.next(
      "game_state",
      (d) => d.game?.round === round,
    );
    if (round === 1) gameId = results!.nextRound!.gameId;
    expect(results?.sessionWins).toBeUndefined();
    expect(game).toMatchObject({
      phase: round === 1 ? 2 : 3,
      roundWinnerIndex: 7,
      drawPileCount: 11,
    });
  }
  const reset = await host.client.next("room_state", (d) => !!d.room.rematch);
  expect(reset.room.rematch!.gameId).toBe(gameId);
  const history = await gameHistory(db, winner.user.id, "full", { page: 1, pageSize: 5 });
  expect(history?.games[0]).toMatchObject({ id: gameId, playerCount: 8, ranked: true, won: true });
  const ratings = await db
    .select()
    .from(schema.ratingChanges)
    .where(eq(schema.ratingChanges.gameId, gameId));
  expect(ratings).toHaveLength(8);
  expect(ratings.find((r) => r.userId === winner.user.id)?.ratingAfter).toBe(1016);

  for (const seat of seats) {
    seat.client.send({ type: "set_rematch", data: { gameId, ready: true } });
    await seat.client.next("action_result", (d) => d.action === "set_rematch");
  }
  const next = await host.client.next(
    "room_state",
    (d) => d.room.pendingDealChoice?.dealerIndex === 2,
  );
  expect(next.room.players).toHaveLength(8);
  seats[1]!.client.send(deal);
  const interim = await host.client.next("game_state", (d) => d.room?.phase === "round_over");
  expect(interim.room?.sessionWins).toBeUndefined();
  await readyForRound(seats, interim.room!.nextRound!.gameId, 1);
  seats[2]!.client.send(deal);
  const final = await host.client.next("game_state", (d) => d.room?.phase === "game_over");
  expect(final.room?.sessionWins).toEqual({ [winner.playerId]: 2 });
});

it("sends one update per changed draft to other players and restores it on restart", async () => {
  const { host, guest, code } = await start();
  const revision = async () => {
    const [row] = await db
      .select({ revision: schema.rooms.revision })
      .from(schema.rooms)
      .where(eq(schema.rooms.code, code));
    return row!.revision;
  };
  host.client.clear();
  guest.client.clear();
  const before = await revision();
  guest.client.send({ type: "draft_update", data: { compositions: [] } });
  guest.client.send({ type: "draw", data: { source: "deck" } });
  const { game, room } = await guest.client.next("game_state");
  expect(room).toBeUndefined();
  expect((await host.client.next("game_state")).room).toBeUndefined();
  expect(host.client.pending()).toEqual([]);
  expect(guest.client.pending()).toEqual(["action_result"]);
  guest.client.clear();
  host.client.clear();
  const compositions = [{ id: "drag", cards: [game!.hand[0]!] }];
  for (let i = 0; i < 3; i++) guest.client.send({ type: "draft_update", data: { compositions } });
  // An emote is queued after all three previews. It doesn't write to Postgres.
  guest.client.send({ type: "send_emote", data: { emoji: "👋" } });
  await guest.client.next("room_state");
  await host.client.next("room_state");
  expect(guest.client.pending()).toEqual([]);
  expect(host.client.pending()).toEqual(["draft_update"]);
  expect(await host.client.next("draft_update")).toMatchObject({
    playerId: guest.playerId,
    round: 1,
    turnNumber: 1,
    draftCompositions: compositions,
  });
  await vi.waitFor(async () => expect(await revision()).toBe(before + 1));
  await server.stop();
  server = await serve(config, db, report);
  const returning = await open(host.cookie);
  await returning.connect();
  const loaded = await returning.next("game_state");
  expect(loaded.game?.turnActivity?.draftCompositions).toEqual(compositions);
  expect(loaded.game?.players[1]?.hand).toBeUndefined();
});

it("recovers on the first reconnect when the previous server saves after startup", async () => {
  const { host, guest, code } = await start();
  // The replacement has already read the room before the last move and
  // the old server's disconnect checkpoints reach Postgres.
  const previous = server;
  server = await serve(config, db, report);
  guest.client.send({ type: "draw", data: { source: "deck" } });
  const drawn = await guest.client.next("game_state").finally(() => previous.stop());
  const returning = await open(guest.cookie);
  const other = await open(host.cookie);
  const [a, b] = await Promise.all([returning.connect(), other.connect()]);
  expect(a).toEqual({ playerId: guest.playerId, sessionId: guest.sessionId });
  expect(b.playerId).toBe(host.playerId);
  const loaded = await returning.next("game_state");
  expect(loaded.room?.code).toBe(code);
  expect(loaded.game?.hand).toEqual(drawn.game!.hand);
  expect(loaded.game?.turn.hasDrawn).toBe(true);
  expect((await other.next("game_state")).game?.players[1]?.hand).toBeUndefined();
  returning.send({ type: "discard", data: { cardIndex: 0, card: loaded.game!.hand[0]! } });
  expect((await other.next("game_state")).game?.turn.playerId).toBe(host.playerId);
});

it("refreshes both hands and rejects a conflicting forfeit without recording a result", async () => {
  const { host, guest, code } = await start();
  const other = new Rooms(db);
  await other.restore();
  const room = other.get(code)!;
  await other.save({ ...room, players: room.players.map((p) => ({ ...p, name: "Updated" })) });
  guest.client.send({ type: "forfeit_game", requestId: "stale", data: {} });
  expect(await guest.client.next("error")).toMatchObject({
    code: "room_changed",
    action: "forfeit_game",
    requestId: "stale",
  });
  for (const { client } of [guest, host]) {
    const refreshed = await client.next("game_state");
    expect(refreshed.room?.players[0]?.name).toBe("Updated");
    expect(refreshed.game?.hand).toHaveLength(12);
    expect(refreshed.game?.phase).toBe(1);
  }
  const [game] = await db.select().from(schema.games).where(eq(schema.games.id, room.match!.id));
  expect(game?.status).toBe("in_progress");
  guest.client.send({ type: "draw", data: { source: "deck" } });
  expect((await guest.client.next("game_state")).game?.hand).toHaveLength(13);
  expect((await host.client.next("game_state")).game?.players[1]?.hand).toBeUndefined();
});

it("keeps the newer seat and lobby when a disconnect races a room reset", async () => {
  const { host, guest, code } = await start();
  const other = new Rooms(db);
  await other.restore();
  const seat = {
    ...other.get(code)!.players[0]!,
    playerId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
  };
  await other.save(newRoom(code, seat));
  host.client.clear();
  guest.client.socket.close();
  expect(await host.client.next("connected")).toEqual({
    playerId: seat.playerId,
    sessionId: seat.sessionId,
  });
  const latest = await host.client.next("room_state");
  expect(latest.room.phase).toBe("lobby");
  expect(latest.room.hostPlayerId).toBe(seat.playerId);
  host.client.send({ type: "leave_room", data: {} });
  await host.client.next("left_room");
  expect(host.client.pending()).not.toContain("room_state");
});

it("evicts a deleted room instead of reviving it on a stale write", async () => {
  const { client } = await player("Host");
  client.send({ type: "create_room", data: {} });
  const { room } = await client.next("room_state");
  await db.delete(schema.rooms).where(eq(schema.rooms.code, room.code));
  client.send({ type: "leave_room", data: {} });
  expect((await client.next("error")).code).toBe("room_changed");
  await client.next("left_room");
  client.send({ type: "create_room", data: {} });
  expect((await client.next("room_state")).room.players).toHaveLength(1);
});

it("restores a waiting lobby without sending a game", async () => {
  const { client, cookie, playerId } = await player("Waiting");
  client.send({ type: "create_room", data: {} });
  const { room } = await client.next("room_state");
  const replacement = await open(cookie);
  expect((await replacement.connect()).playerId).toBe(playerId);
  expect((await replacement.next("room_state")).room).toEqual(room);
});

it("routes friend requests and single-use invites only to their recipients", async () => {
  const a = await player("Host");
  const b = await player("Guest");
  a.client.send({ type: "send_friend_request", data: { userId: b.user.id }, requestId: "1" });
  const incoming = await b.client.next("social_state", (d) => !!d.incomingFriendRequests?.length);
  b.client.send({
    type: "respond_friend_request",
    data: { requestId: incoming.incomingFriendRequests![0]!.id, accept: true },
  });
  await a.client.next("social_state", (d) => d.friends?.[0]?.id === b.user.id);
  a.client.send({ type: "create_room", data: {} });
  const { room } = await a.client.next("room_state");
  a.client.send({ type: "send_game_invite", data: { userId: b.user.id } });
  const declined = await b.client.next("social_state", (d) => !!d.gameInvites?.length);
  b.client.send({
    type: "respond_game_invite",
    data: { inviteId: declined.gameInvites![0]!.id, accept: false },
  });
  await b.client.next("social_state", (d) => d.gameInvites?.length === 0);
  a.client.send({ type: "send_game_invite", data: { userId: b.user.id } });
  const invited = await b.client.next("social_state", (d) => !!d.gameInvites?.length);
  const inviteId = invited.gameInvites![0]!.id;
  b.client.send({ type: "respond_game_invite", data: { inviteId, accept: true } });
  expect((await b.client.next("room_state")).room.code).toBe(room.code);
  b.client.send({ type: "respond_game_invite", data: { inviteId, accept: true } });
  expect((await b.client.next("error")).code).toBe("game_invite_not_found");
  a.client.send({ type: "leave_room", data: {} });
  await a.client.next("left_room");
  expect((await b.client.next("room_state")).room.hostPlayerId).toBe(b.playerId);
});

it("keeps spectators out of hands, shows public drafts, records an abort and ends spectating", async () => {
  const { host, guest, code } = await start();
  const watcher = await player("Friend");
  const watch = { type: "spectate_game", data: { userId: host.user.id } } as const;
  watcher.client.send(watch);
  expect((await watcher.client.next("error")).code).toBe("not_friends");
  const req = await requestFriend(db, host.user.id, watcher.user.id);
  await respondFriend(db, watcher.user.id, req.id, true);
  watcher.client.send(watch);
  const view = await watcher.client.next("game_state");
  expect(view.spectating).toBe(true);
  expect(view.room?.spectatorCount).toBe(1);
  expect(view.game?.hand).toEqual([]);
  expect(view.game?.players.every((p) => !p.hand)).toBe(true);
  guest.client.send({ type: "draw", data: { source: "deck" } });
  const drawn = await guest.client.next("game_state");
  expect((await watcher.client.next("game_state")).room).toBeUndefined();
  const card = drawn.game!.hand[0]!;
  guest.client.send({
    type: "draft_update",
    data: { compositions: [{ id: "draft", cards: [card] }] },
  });
  const draft = await watcher.client.next("draft_update");
  expect(draft.draftCompositions[0]?.cards).toEqual([card]);
  guest.client.send({ type: "report_issue", data: { description: "Stuck", requestAbort: true } });
  const proposal = await host.client.next("room_state", (d) => !!d.room.endProposal);
  host.client.send({
    type: "vote_end_game",
    data: { proposalId: proposal.room.endProposal!.id, approve: true },
  });
  const result = await watcher.client.next("game_state", (d) => d.game?.phase === 3);
  expect(result.room?.conclusion?.kind).toBe("technical_abort");
  await watcher.client.next("spectating_ended");
  const [record] = await db.select().from(schema.reports).where(eq(schema.reports.roomCode, code));
  expect(record!.gameState.players[1]?.hand).toHaveLength(13);
  expect((await gameHistory(db, host.user.id, "all", { page: 1, pageSize: 10 }))?.games).toEqual(
    [],
  );
});

it("handles emotes, leaving the last seat, invalid messages and room limits", async () => {
  const { client, cookie } = await player("Host");
  client.socket.send("{");
  expect((await client.next("error")).code).toBe("invalid_data");
  client.socket.send(
    JSON.stringify({ type: "draw", requestId: "malformed", data: { source: "other" } }),
  );
  expect(await client.next("error")).toMatchObject({
    action: "draw",
    requestId: "malformed",
    code: "unknown_draw_source",
  });
  client.send({ type: "create_room", data: {} });
  const { room } = await client.next("room_state");
  client.send({ type: "send_emote", data: { emoji: "👋" } });
  expect((await client.next("room_state")).room.players[0]?.activeEmote?.emoji).toBe("👋");
  client.send({ type: "leave_room", data: {} });
  await client.next("left_room");
  expect(await db.select().from(schema.rooms).where(eq(schema.rooms.code, room.code))).toHaveLength(
    0,
  );
  for (let i = 0; i < 11; i++) {
    client.send({ type: "join_room", data: { roomCode: room.code } });
    expect((await client.next("error")).code).toBe(
      i === 10 ? "rate_limit_exceeded" : "room_not_found",
    );
  }
  for (let i = 0; i < 2; i++) {
    client.send({ type: "create_room", data: {} });
    await client.next("room_state");
    client.send({ type: "leave_room", data: {} });
    await client.next("left_room");
  }
  client.send({ type: "create_room", data: {} });
  expect((await client.next("error")).code).toBe("rate_limit_exceeded");
  client.socket.send(new Uint8Array([0]));
  expect((await client.closed).code).toBe(1003);
  const reconnected = await open(cookie);
  await reconnected.connect();
  reconnected.send({ type: "join_room", data: { roomCode: room.code } });
  reconnected.send({ type: "create_room", data: {} });
  for (const action of ["join_room", "create_room"])
    expect(await reconnected.next("error")).toMatchObject({ action, code: "rate_limit_exceeded" });
});

it("ends a spectator's access on stop and on removal by their friend", async () => {
  const { host } = await start();
  const watcher = await player("Friend");
  const req = await requestFriend(db, host.user.id, watcher.user.id);
  await respondFriend(db, watcher.user.id, req.id, true);
  const watch = { type: "spectate_game", data: { userId: host.user.id } } as const;
  watcher.client.send(watch);
  await watcher.client.next("game_state");
  watcher.client.send({ type: "stop_spectating", data: {} });
  await watcher.client.next("spectating_ended");
  watcher.client.send(watch);
  await watcher.client.next("game_state");
  host.client.send({ type: "remove_friend", data: { userId: watcher.user.id } });
  await watcher.client.next("spectating_ended");
  watcher.client.send(watch);
  expect((await watcher.client.next("error")).code).toBe("not_friends");
});

it("rejects malformed upgrades, floods and connections exceeding the handshake bucket", async () => {
  const api = url().replace("ws:", "http:");
  const headers = { origin: config.FRONTEND_URL };
  const { cookie } = await login("Excess");
  const client = await open(cookie);
  for (let i = 0; i < 100; i++) client.socket.send("{}");
  expect((await client.closed).code).toBe(1008);
  expect((await fetch(api, { headers })).status).toBe(400);
  for (let i = 0; i < 11; i++) await (await fetch(api, { headers })).text();
  expect((await fetch(api, { headers })).status).toBe(429);
});

it("keeps an idle API quiet and catches up on maintenance with returning traffic", async () => {
  await server.stop();
  vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval"] });
  try {
    server = await serve(config, db, report);
    using ready = spyOn(db, "ready");
    using remove = spyOn(db, "delete");
    using heartbeat = spyOn(Sockets.prototype, "heartbeat");
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(ready).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(heartbeat).not.toHaveBeenCalled();

    const { client } = await player("Returning");
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(4));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(heartbeat).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(4);
    client.socket.close();
    await client.closed;
  } finally {
    vi.useRealTimers();
  }
});

it("revalidates idle sockets together and disconnects a revoked session without a new command", async () => {
  const limits = new Limits();
  const lobby = new Lobby(db, limits, report);
  const verifier = connect(config.DATABASE_URL);
  const failures: unknown[] = [];
  const sockets = new Sockets(verifier, auth, lobby, limits, (e) => failures.push(e));
  const local = Bun.serve<Connection>({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req, server) {
      return sockets.upgrade(server, req, "127.0.0.1");
    },
    websocket: sockets.handlers,
  });
  try {
    await sockets.heartbeat();
    const identity = await login("Connected");
    const client = await Client.open(
      "ws://127.0.0.1:" + local.port,
      identity.cookie,
      config.FRONTEND_URL,
    );
    await client.connect();
    await client.next("social_state");
    await sockets.heartbeat();
    expect(client.socket.readyState).toBe(WebSocket.OPEN);
    await db.delete(schema.session).where(eq(schema.session.id, identity.session.id));
    await sockets.heartbeat();
    expect(await client.closed).toMatchObject({ code: 1008, reason: "auth_required" });
    const second = await login("Verifier");
    const connected = await Client.open(
      "ws://127.0.0.1:" + local.port,
      second.cookie,
      config.FRONTEND_URL,
    );
    await connected.connect();
    await connected.next("social_state");
    await verifier.$client.close();
    await sockets.heartbeat();
    expect(await connected.closed).toMatchObject({ code: 1008, reason: "internal_error" });
    expect(failures).toHaveLength(1);
  } finally {
    await verifier.$client.close();
    await sockets.shutdown();
    await local.stop(true);
  }
});

it("contains failures in the upgrade handler without returning the internal message", async () => {
  const failure = new Error("private diagnostic");
  using upgrade = spyOn(Sockets.prototype, "upgrade").mockImplementationOnce(() => {
    throw failure;
  });
  const response = await fetch(url().replace("ws:", "http:"), {
    headers: { origin: config.FRONTEND_URL },
  });
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ code: "internal_error" });
  expect(errors.splice(0)).toEqual([failure]);
});

it("retains live players and reports failures from either presence lookup", async () => {
  const offline = connect(config.DATABASE_URL);
  await offline.$client.close();
  const failures: unknown[] = [];
  const audience = new Audience(new Rooms(db), offline, (e) => failures.push(e));
  const userId = crypto.randomUUID();
  const peer = { userId, name: "Offline", imageUrl: "", send: () => {} };
  const seat = { ...peer, playerId: crypto.randomUUID(), sessionId: crypto.randomUUID() };
  audience.players.set(userId, { peer, seat });
  await audience.changed([userId]);
  await audience.refresh([userId]);
  expect(failures).toHaveLength(2);
  expect(audience.online(userId)).toBe(true);
});

it("releases an accepted handshake if shutdown starts before open", async () => {
  const limits = new Limits();
  const sockets = new Sockets(db, auth, new Lobby(db, limits, report), limits, report);
  const local = Bun.serve<Connection>({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req, server) {
      return sockets.upgrade(server, req, "127.0.0.1");
    },
    websocket: {
      ...sockets.handlers,
      open(ws) {
        void sockets.shutdown();
        return sockets.handlers.open!(ws);
      },
    },
  });
  try {
    const client = await Client.open("ws://127.0.0.1:" + local.port, "", config.FRONTEND_URL);
    expect((await client.closed).code).toBe(1001);
    expect((await fetch(local.url)).status).toBe(503);
  } finally {
    await local.stop(true);
  }
});

async function guestPlayer(name: string) {
  const res = await fetch(`http://127.0.0.1:${server.port}/auth/guest`, {
    method: "POST",
    headers: { origin: config.FRONTEND_URL, "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  expect(res.status).toBe(204);
  const cookie = res.headers
    .getSetCookie()
    .find((c) => c.includes("session_token="))!
    .split(";")[0]!;
  const client = await open(cookie);
  const seat = await client.connect();
  const social = await client.next("social_state");
  expect(social).toEqual({
    userId: expect.any(String),
    friends: [],
    incomingFriendRequests: [],
    outgoingFriendRequestUserIds: [],
    gameInvites: [],
  });
  return { client, cookie, ...seat, userId: social.userId! };
}

it("plays a quick game with a guest and resumes the same rematch after restart", async () => {
  const host = await player("Lina");
  const guest = await guestPlayer("Jānis");
  guest.client.send({ type: "send_friend_request", data: { userId: host.user.id } });
  expect((await guest.client.next("error")).code).toBe("guest_social");
  host.client.send({ type: "send_friend_request", data: { userId: guest.userId } });
  expect((await host.client.next("error")).code).toBe("social_user_not_found");
  host.client.send({ type: "create_room", data: {} });
  const { room } = await host.client.next("room_state");
  guest.client.send({ type: "join_room", data: { roomCode: room.code } });
  const joined = await host.client.next("room_state", (d) => d.room.players.length === 2);
  expect(joined.room.players[1]).toMatchObject({ name: "Jānis", isGuest: true });
  expect(joined.room.players[1]).not.toHaveProperty("userId");
  host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "full" } });
  expect((await host.client.next("error")).code).toBe("guest_quick_only");
  host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "quick" } });
  await guest.client.next("room_state", (d) => !!d.room.pendingDealChoice);
  guest.client.send({ type: "choose_dealing", data: { dealType: "round_robin", cutSize: 0 } });
  const game = await guest.client.next("game_state");
  expect(game.game?.hand).toHaveLength(12);
  await host.client.next("game_state");
  host.client.send({ type: "request_end_game", data: { kind: "mutual_end" } });
  const proposal = await guest.client.next("room_state", (d) => !!d.room.endProposal);
  guest.client.send({
    type: "vote_end_game",
    data: { proposalId: proposal.room.endProposal!.id, approve: true },
  });
  const lobby = await host.client.next("room_state", (d) => !!d.room.rematch);
  const gameId = lobby.room.rematch!.gameId;
  host.client.send({ type: "set_rematch", data: { gameId, ready: true }, requestId: "again" });
  expect(
    (await host.client.next("action_result", (d) => d.action === "set_rematch")).requestId,
  ).toBe("again");
  await guest.client.next("room_state", (d) => d.room.rematch?.readyPlayerIds.length === 1);
  await server.stop();
  server = await serve(config, db, report);
  const first = await open(host.cookie);
  const second = await open(guest.cookie);
  await first.connect();
  const same = await second.connect();
  expect(same.playerId).toBe(guest.playerId);
  const restored = await second.next("room_state");
  expect(restored.room.rematch?.readyPlayerIds).toEqual([host.playerId]);
  second.send({ type: "set_rematch", data: { gameId, ready: true } });
  const pending = await first.next("room_state", (d) => !!d.room.pendingDealChoice);
  expect(pending.room.pendingDealChoice).toMatchObject({
    chooserPlayerId: host.playerId,
    dealerIndex: 1,
  });
  first.send({ type: "choose_dealing", data: { dealType: "round_robin", cutSize: 0 } });
  const next = await second.next("game_state");
  expect(next.room?.code).toBe(room.code);
  expect(next.room?.gameMode).toBe("quick");
  expect(next.room?.rematch).toBeUndefined();
  expect(next.game?.players[0]?.hand).toBeUndefined();
  expect(next.game?.hand).toHaveLength(12);
  second.send({ type: "forfeit_game", data: {} });
  const final = await first.next("game_state", (d) => d.room?.phase === "game_over");
  expect(final.room?.sessionWins).toEqual({ [host.playerId]: 1 });
});

it("releases a guest's seat on logout and cleans up old guests without games", async () => {
  const guest = await guestPlayer("Transient");
  const regular = await player("Permanent");
  guest.client.send({ type: "create_room", data: {} });
  const { room } = await guest.client.next("room_state");
  regular.client.send({ type: "join_room", data: { roomCode: room.code } });
  await regular.client.next("room_state", (d) => d.room.players.length === 2);
  const response = await fetch(`http://127.0.0.1:${server.port}/auth/logout`, {
    method: "POST",
    headers: { cookie: guest.cookie, origin: config.FRONTEND_URL },
  });
  expect(response.status).toBe(204);
  const only = await regular.client.next("room_state", (d) => d.room.players.length === 1);
  expect(only.room.hostPlayerId).toBe(regular.playerId);
  expect(only.room.gameMode).toBe("full");
  await db
    .update(schema.user)
    .set({ createdAt: new Date(0) })
    .where(eq(schema.user.id, guest.userId));
  await server.stop();
  server = await serve(config, db, report);
  expect(await db.select().from(schema.user).where(eq(schema.user.id, guest.userId))).toHaveLength(
    0,
  );
});

it("resolves an expired guest in a live game on restore and preserves outcomes", async () => {
  const host = await player("Lina");
  const guest = await guestPlayer("Temporary");
  host.client.send({ type: "create_room", data: {} });
  const { room } = await host.client.next("room_state");
  guest.client.send({ type: "join_room", data: { roomCode: room.code } });
  await host.client.next("room_state", (d) => d.room.players.length === 2);
  host.client.send({ type: "start_game", data: { dealerIndex: 0, gameMode: "quick" } });
  await guest.client.next("room_state", (d) => !!d.room.pendingDealChoice);
  guest.client.send({ type: "choose_dealing", data: { dealType: "round_robin", cutSize: 0 } });
  await host.client.next("game_state");
  await server.stop();
  await db
    .update(schema.user)
    .set({ createdAt: new Date(0) })
    .where(eq(schema.user.id, guest.userId));
  await db
    .update(schema.session)
    .set({ expiresAt: new Date(0) })
    .where(eq(schema.session.userId, guest.userId));
  server = await serve(config, db, report);
  const reconnected = await open(host.cookie);
  await reconnected.connect();
  const next = await reconnected.next("room_state");
  expect(next.room.players.map((p) => p.playerId)).toEqual([host.playerId]);
  expect(next.room.phase).toBe("lobby");
  expect(next.room.rematch).toBeUndefined();
  const results = await db
    .select()
    .from(schema.results)
    .where(eq(schema.results.userId, guest.userId));
  expect(results).toHaveLength(1);
  expect(results[0]!.forfeited).toBe(true);
  // The host still gets an unranked history entry. Neither side gets a rating change.
  const history = await gameHistory(db, host.user.id, "all", { page: 1, pageSize: 5 });
  expect(history?.games).toMatchObject([{ gameMode: "quick", ranked: false, won: true }]);
  const changes = await db
    .select()
    .from(schema.ratingChanges)
    .where(eq(schema.ratingChanges.gameId, results[0]!.gameId));
  expect(changes).toEqual([]);
});
