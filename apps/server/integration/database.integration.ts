import { beforeAll, beforeEach, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { newDeck, startGame, forfeit, endWithoutWinner, reportSnapshot } from "@compositions/game";
import {
  analytics,
  bugReport,
  bugReports,
  completeReport,
  consumeInvite,
  friendIds,
  gameHistory,
  getInvite,
  inviteFriend,
  leaderboard,
  parseCursor,
  playerProfile,
  removeFriend,
  requestFriend,
  requireFriend,
  respondFriend,
  saveGame,
  schema,
  socialStates,
  type Checkpoint,
} from "@compositions/db";
import { Rooms } from "../src/rooms";
import { newRoom } from "../src/room";
import { join } from "../src/transition";
import { isolatedDatabase } from "./fixture";

const { db, addUser } = isolatedDatabase();
let a: string, b: string, c: string;
beforeAll(async () => {
  a = (await addUser("Ana")).id;
  b = (await addUser("Bea")).id;
  c = (await addUser("Cai")).id;
});

beforeEach(async () => {
  await db.delete(schema.games);
  await db.delete(schema.careers);
  await db.delete(schema.friendships);
});

function fixture(mode: "full" | "quick" = "full", userIds = [a, b]): Checkpoint {
  const players = userIds.map((userId) => ({ userId, playerId: crypto.randomUUID() }));
  return {
    id: crypto.randomUUID(),
    roomCode: "ABC123",
    startedAt: Date.parse("2026-03-29T20:59:30Z"),
    playtimeMs: 18500,
    players,
    game: startGame(
      players.map((p) => p.playerId),
      mode,
      0,
      { dealType: "round_robin", cutSize: 0 },
      newDeck(),
    ),
  };
}
function finish(checkpoint: Checkpoint): Checkpoint {
  return {
    ...checkpoint,
    game: forfeit(checkpoint.game, checkpoint.players[1]!.playerId),
    conclusion: { kind: "forfeit" },
  };
}
function save(c: Checkpoint) {
  return db.transaction((tx) => saveGame(tx, c, c.startedAt + c.playtimeMs));
}

it("saves checkpoints and exactly one terminal result across retries", async () => {
  const open = fixture();
  await save(open);
  expect((await playerProfile(db, a))?.rankedFull.gamesPlayed).toBe(0);
  const done = finish(open);
  await Promise.all([save(done), save(done)]);
  await save(open);
  expect((await playerProfile(db, a))?.rankedFull).toMatchObject({
    gamesPlayed: 1,
    gamesWon: 1,
    totalPlaytimeSeconds: 18,
  });
  expect((await playerProfile(db, b))?.rankedFull).toMatchObject({
    gamesPlayed: 1,
    gamesWon: 0,
    totalPlacement: 2,
  });
  const changes = await db
    .select()
    .from(schema.ratingChanges)
    .where(eq(schema.ratingChanges.gameId, open.id));
  expect(changes.map((r) => r.ratingAfter).sort((a, b) => a - b)).toEqual([984, 1016]);
  const page = { page: 1, pageSize: 5 };
  expect(await gameHistory(db, b, "full", page)).toMatchObject({
    totalItems: 1,
    games: [
      {
        id: open.id,
        status: "forfeit",
        ranked: true,
        placement: 2,
        forfeited: true,
        playtimeSeconds: 18,
      },
    ],
  });
  expect(await gameHistory(db, crypto.randomUUID(), "all", page)).toBeNull();
  expect(await playerProfile(db, crypto.randomUUID())).toBeNull();
});

it("keeps quick history separate and excludes consensual endings from rankings", async () => {
  await save(finish(fixture()));
  const stopped = fixture();
  await save({
    ...stopped,
    game: endWithoutWinner(stopped.game),
    conclusion: { kind: "mutual_end" },
  });
  await save(finish(fixture("quick")));
  expect(await playerProfile(db, a)).toMatchObject({
    rankedFull: { gamesPlayed: 1 },
    quick: { gamesPlayed: 1, gamesWon: 1 },
  });
  expect(await gameHistory(db, a, "quick", { page: 1, pageSize: 1 })).toMatchObject({
    totalItems: 1,
    games: [{ ranked: false, gameMode: "quick" }],
  });
  expect(await gameHistory(db, a, "all", { page: 2, pageSize: 1 })).toMatchObject({
    totalItems: 2,
    totalPages: 2,
  });
  expect(await db.select().from(schema.ratingChanges)).toHaveLength(2);
});

it("paginates a stable leaderboard, returns the viewer and resets stale cursors", async () => {
  await save(finish(fixture()));
  const first = await leaderboard(db, b, "elo", "global", 1);
  expect(first).toMatchObject({
    reset: false,
    players: [{ playerId: a, rank: 1, score: 1016, tier: "bronze" }],
    placement: { playerId: b, rank: 2 },
  });
  const cursor = parseCursor(first.nextCursor!, "elo", "global")!;
  expect(parseCursor(first.nextCursor!, "games", "global")).toBeNull();
  expect(parseCursor("%%", "elo", "global")).toBeNull();
  expect((await leaderboard(db, b, "elo", "global", 1, cursor)).players[0]?.playerId).toBe(b);
  expect((await leaderboard(db, b, "games", "friends", 10)).players).toHaveLength(1);
  await save(finish(fixture("full", [b, c])));
  const reset = await leaderboard(db, b, "elo", "global", 1, cursor);
  expect(reset.reset).toBe(true);
  expect(reset.players[0]?.rank).toBe(1);
  const last = await leaderboard(db, c, "elo", "global", 1);
  expect(last.players.map((p) => p.playerId)).toEqual([a]);
  expect(last.placement).toMatchObject({ playerId: c, rank: 3 });
  const secondCursor = parseCursor(last.nextCursor!, "elo", "global")!;
  await db.update(schema.careers).set({ rating: 1200 }).where(eq(schema.careers.userId, c));
  const moved = await leaderboard(db, c, "elo", "global", 1, secondCursor);
  expect(moved.reset).toBe(true);
  expect(moved.players[0]?.playerId).toBe(c);
  const firstFriend = await requestFriend(db, c, b);
  await respondFriend(db, b, firstFriend.id, true);
  const secondFriend = await requestFriend(db, a, c);
  await respondFriend(db, c, secondFriend.id, true);
  const friends = await leaderboard(db, c, "elo", "friends", 10);
  expect(friends.players.map((p) => p.playerId)).toEqual([c, a, b]);
  for (const metric of ["wins", "games", "playtime", "rounds", "points"] as const) {
    const board = await leaderboard(db, b, metric, "global", 3);
    expect(board.players).toHaveLength(3);
    expect(board.players[0]!.tier).toBeUndefined();
  }
});

it("counts Riga dates across the spring DST boundary with an equal preceding window", async () => {
  await save(finish(fixture()));
  await save(finish(fixture("quick")));
  await save(finish(fixture("full", [b, c])));
  const stopped = fixture();
  await save({
    ...stopped,
    game: endWithoutWinner(stopped.game),
    conclusion: { kind: "mutual_end" },
  });
  const open = fixture();
  await save({ ...open, startedAt: Date.parse("2026-03-29T21:00:00Z") });
  const data = await analytics(db, { from: "2026-03-29", to: "2026-03-30" });
  expect(data.current).toMatchObject({ games: 5, activePlayers: 3, healthyFinishRate: 0 });
  expect(data.previous.games).toBe(0);
  expect(data.points[0]).toMatchObject({
    date: "2026-03-29",
    games: 4,
    forfeit: 3,
    mutualEnd: 1,
    newPlayers: 3,
  });
  expect(data.points[1]).toMatchObject({ date: "2026-03-30", inProgress: 1, returningPlayers: 2 });
  const later = await analytics(db, { from: "2026-03-30", to: "2026-03-31" });
  expect(later.points[0]).toEqual(data.points[1]!);
  expect(later.points[1]).toMatchObject({ newPlayers: 0, returningPlayers: 0, activePlayers: 0 });
  expect(later.previous.games).toBe(4);
});

it("stores the complete snapshot privately and retires reports exactly once", async () => {
  const { game, players, roomCode } = fixture();
  const [report] = await db
    .insert(schema.reports)
    .values({
      roomCode,
      reporterPlayerId: players[0]!.playerId,
      reporterUserId: a,
      description: "Example",
      requestedAbort: true,
      round: 1,
      turn: 1,
      gameState: reportSnapshot(game),
    })
    .returning();
  const id = report!.id;
  expect((await bugReports(db, { page: 1, pageSize: 10 })).reports[0]).not.toHaveProperty(
    "gameState",
  );
  expect((await bugReport(db, id))?.gameState).toMatchObject({ version: 1, round: 1 });
  expect(await completeReport(db, id)).toBe(true);
  expect(await completeReport(db, id)).toBe(false);
  expect(await bugReport(db, id)).toBeNull();
});

it("guards friendship and invite ownership, including duplicate requests in reverse", async () => {
  await save(finish(fixture()));
  const read = () =>
    socialStates(db, [a, b, c], () => ({
      online: true,
      activeGame: { startedAt: new Date().toISOString() },
    }));
  await expect(requestFriend(db, a, a)).rejects.toThrow("friend_request_self");
  const req = await requestFriend(db, a, b);
  await expect(requestFriend(db, b, a)).rejects.toThrow("friend_relationship_exists");
  await expect(respondFriend(db, a, req.id, true)).rejects.toThrow("friend_request_not_found");
  const pending = await read();
  expect(pending.get(a)?.outgoingFriendRequestUserIds).toEqual([b]);
  expect(pending.get(b)?.incomingFriendRequests[0]?.user.activeGame).toBeUndefined();
  expect(await respondFriend(db, b, req.id, true)).toBe(a);
  expect(await friendIds(db, [a])).toEqual([b]);
  const second = await requestFriend(db, c, a);
  await respondFriend(db, a, second.id, true);
  expect((await read()).get(a)?.friends.map((f) => f.name)).toEqual(["Bea", "Cai"]);
  await removeFriend(db, a, c);
  expect((await leaderboard(db, b, "wins", "friends", 5)).players).toHaveLength(2);
  const invite = await inviteFriend(db, a, b, "ABC123");
  const next = await inviteFriend(db, a, b, "ABC123");
  await expect(getInvite(db, b, invite.id)).rejects.toThrow("game_invite_not_found");
  await expect(consumeInvite(db, c, next.id)).rejects.toThrow("game_invite_not_found");
  const state = (await read()).get(b)!;
  expect(state.friends[0]?.activeGame).toBeDefined();
  expect(state.gameInvites.map((i) => i.id)).toEqual([next.id]);
  expect((await consumeInvite(db, b, next.id)).senderId).toBe(a);
  await removeFriend(db, b, a);
  await expect(requireFriend(db, a, b)).rejects.toThrow("not_friends");
});

it("rolls back a room change with an invalid invite and rejects stale owners", async () => {
  const seat = (userId: string) => ({
    userId,
    name: "Seat",
    imageUrl: "",
    playerId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
  });
  const first = new Rooms(db),
    other = new Rooms(db);
  const initial = newRoom("ABC234", seat(a));
  await first.create(initial);
  await other.restore();
  const joined = join(initial, seat(b));
  await expect(
    first.save(joined, { invite: { recipientId: b, id: crypto.randomUUID() } }),
  ).rejects.toThrow("game_invite_not_found");
  expect(first.forUser(b)).toBeUndefined();
  await first.save(joined);
  await expect(other.save(join(initial, seat(c)))).rejects.toThrow("Conflicting room revision");
  expect(other.forUser(b)?.players).toEqual(joined.players);
  expect(other.forUser(c)).toBeUndefined();
  const restored = new Rooms(db);
  await restored.restore();
  expect(restored.forUser(b)?.players).toEqual(joined.players);
  expect(restored.forUser(c)).toBeUndefined();
  const duplicate = newRoom("ABC235", seat(a));
  await other.create(duplicate);
  await expect(new Rooms(db).restore()).rejects.toThrow("Duplicate active seat");
});
it("rolls back partial results when a finished game has no legitimate winner", async () => {
  const checkpoint = finish(fixture());
  checkpoint.game.roundWinnerIndex = 1;
  await expect(save(checkpoint)).rejects.toThrow("Invalid game winner");
  expect(await db.select().from(schema.games)).toHaveLength(0);
  expect(await db.select().from(schema.results)).toHaveLength(0);
});
