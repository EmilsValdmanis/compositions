import { expect, it } from "bun:test";
import type { Auth } from "@compositions/auth";
import type { Database } from "@compositions/db";
import { Limits } from "./limits";
import type { Lobby } from "./lobby";
import { Sockets, type Connection } from "./sockets";

it("skips per-frame session DB queries for all gameplay commands, honors expiry and heartbeat renewal", async () => {
  let sessionLookups = 0;
  let sessionAlive = true;
  const handled: string[] = [];

  const db = {
    ready: async () => {},
    select: () => ({
      from: () => ({
        where: async () => {
          sessionLookups++;
          return sessionAlive ? [{ id: "sess-1" }] : [];
        },
      }),
    }),
  } as unknown as Database;

  const auth = {
    api: {
      getSession: async () => ({
        user: {
          id: "00000000-0000-4000-8000-000000000001",
          name: "Player",
          email: "player@example.com",
          image: "",
          isAnonymous: false,
        },
        session: {
          id: "sess-1",
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    },
  } as unknown as Auth;

  const lobby = {
    connect: async () => {},
    disconnect: async () => {},
    handle: async (_peer: unknown, cmd: { type: string }) => {
      handled.push(cmd.type);
    },
    drain: async () => {},
  } as unknown as Lobby;

  const sockets = new Sockets(db, auth, lobby, new Limits(), (err) => {
    throw err;
  });

  const sent: Array<{ type: string; data: Record<string, unknown> }> = [];
  const closed: Array<{ code: number; reason?: string }> = [];
  let pings = 0;
  const ws = {
    readyState: 1,
    data: {
      ip: "127.0.0.1",
      cookie: "session=ok",
      bucket: { allow: () => true },
      pending: true,
      queued: 0,
      tail: Promise.resolve(),
    } as Connection,
    sendText(text: string) {
      sent.push(JSON.parse(text));
    },
    close(code: number, reason?: string) {
      ws.readyState = 3;
      closed.push({ code, reason });
    },
    ping() {
      pings++;
    },
  };

  void sockets.handlers.open!(ws as never);
  const send = async (msg: unknown) => {
    void sockets.handlers.message!(ws as never, JSON.stringify(msg));
    await ws.data.tail;
  };

  await send({ type: "connect", data: {} });
  expect(sessionLookups).toBe(1);

  // All 6 gameplay commands skip DB lookups while recently verified.
  await send({ type: "draw", data: { source: "deck" } });
  await send({ type: "draft_update", data: { compositions: [] } });
  await send({
    type: "play",
    data: { compositions: [], additions: [], reclaims: [] },
  });
  await send({
    type: "play_and_discard",
    data: {
      compositions: [],
      additions: [],
      reclaims: [],
      cardIndex: 0,
      card: { rank: 5, suit: 1 },
    },
  });
  await send({ type: "send_emote", data: { emoji: "👋" } });
  await send({ type: "discard", data: { cardIndex: 0, card: { rank: 5, suit: 1 } } });
  expect(sessionLookups).toBe(1);
  expect(handled).toEqual([
    "draw",
    "draft_update",
    "play",
    "play_and_discard",
    "send_emote",
    "discard",
  ]);

  // Sensitive commands still verify directly against the database.
  await send({ type: "create_room", data: {} });
  expect(sessionLookups).toBe(2);

  // Heartbeat renews verifiedAt and avoids extra per-move lookups even after aging.
  ws.data.login!.verifiedAt = Date.now() - 50_000;
  await sockets.heartbeat();
  expect(sessionLookups).toBe(3);
  expect(pings).toBe(1);
  await send({ type: "draw", data: { source: "deck" } });
  expect(sessionLookups).toBe(3);

  // Overdue heartbeat verification forces a fresh DB check on gameplay commands.
  ws.data.login!.verifiedAt = Date.now() - 50_000;
  sessionAlive = false;
  await send({ type: "draw", data: { source: "deck" } });
  expect(sessionLookups).toBe(4);
  expect(sent.at(-1)).toEqual({
    type: "error",
    data: { code: "auth_required", action: "draw", requestId: undefined },
  });
  expect(closed.at(-1)).toEqual({ code: 1008, reason: "auth_required" });

  // Local expiry immediately rejects gameplay commands without hitting the DB.
  ws.readyState = 1;
  ws.data.login!.verifiedAt = Date.now();
  ws.data.login!.expiresAt = Date.now() - 1;
  await send({ type: "send_emote", data: { emoji: "👋" } });
  expect(sessionLookups).toBe(4);
  expect(closed).toHaveLength(2);
  expect(closed.at(-1)).toEqual({ code: 1008, reason: "auth_required" });

  await sockets.shutdown();
});
