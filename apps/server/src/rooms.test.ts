import { SQL } from "bun";
import { expect, it, spyOn } from "bun:test";
import { DrizzleQueryError } from "drizzle-orm";
import { startGame } from "@compositions/game";
import type { Database } from "@compositions/db";
import { newRoom, type Room, type Seat } from "./room";
import { RoomConflict, Rooms } from "./rooms";

function seat(index: number): Seat {
  const suffix = String(index).padStart(12, "0");
  return {
    userId: `00000000-0000-4000-8000-${suffix}`,
    playerId: `10000000-0000-4000-8000-${suffix}`,
    sessionId: `20000000-0000-4000-8000-${suffix}`,
    name: `Player ${index}`,
    imageUrl: "",
  };
}

function makeRoom(code = "ABCD22"): Room {
  const a = seat(1);
  const b = seat(2);
  const game = startGame([a.playerId, b.playerId], "quick", 0, {
    dealType: "round_robin",
    cutSize: 0,
  });
  return {
    ...newRoom(code, a),
    players: [a, b],
    match: {
      id: "30000000-0000-4000-8000-000000000001",
      startedAt: 1_000,
      playtimeMs: 0,
      game,
    },
  };
}

type StoredRow = { code: string; state: Room; revision: number };

function fakeDb() {
  const rows = new Map<string, StoredRow>();
  const updateGates: Array<() => void> = [];
  const updateWaiters: Array<() => void> = [];
  const selectGates: Array<() => void> = [];
  const selectWaiters: Array<() => void> = [];
  let holdNextUpdates = 0;
  let holdNextSelects = 0;
  let updateCalls = 0;
  let nextErrors: unknown[] = [];
  let nextSelectErrors: unknown[] = [];
  const failByCall = new Map<number, unknown>();

  async function waitUpdateGate() {
    if (holdNextUpdates <= 0) return;
    holdNextUpdates--;
    await new Promise<void>((resolve) => {
      updateGates.push(resolve);
      while (updateWaiters.length) updateWaiters.shift()!();
    });
  }

  async function waitSelectGate() {
    if (holdNextSelects <= 0) return;
    holdNextSelects--;
    await new Promise<void>((resolve) => {
      selectGates.push(resolve);
      while (selectWaiters.length) selectWaiters.shift()!();
    });
  }

  const db = {
    select: () => ({
      from: () => ({
        where: async () => {
          await waitSelectGate();
          if (nextSelectErrors.length) throw nextSelectErrors.shift();
          const row = rows.get("ABCD22");
          return row ? [{ ...row }] : [];
        },
      }),
    }),
    insert: () => ({
      values: async (val: { code: string; state: Room }) => {
        rows.set(val.code, { code: val.code, state: val.state, revision: 1 });
      },
    }),
    update: () => ({
      set: (patch: { state: Room; revision: number }) => ({
        where: () => ({
          returning: async () => {
            updateCalls++;
            await waitUpdateGate();
            if (failByCall.has(updateCalls)) {
              const err = failByCall.get(updateCalls);
              failByCall.delete(updateCalls);
              throw err;
            }
            if (nextErrors.length) throw nextErrors.shift();
            const current = rows.get(patch.state.code);
            if (!current || current.revision !== patch.revision - 1) return [];
            rows.set(patch.state.code, {
              code: patch.state.code,
              state: patch.state,
              revision: patch.revision,
            });
            return [{ code: patch.state.code }];
          },
        }),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: async () => {
          const current = rows.get("ABCD22");
          if (!current) return [];
          rows.delete("ABCD22");
          return [{ code: "ABCD22" }];
        },
      }),
    }),
    transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  };

  return {
    db: db as unknown as Database,
    rows,
    hold(count = 1) {
      holdNextUpdates += count;
    },
    holdSelect(count = 1) {
      holdNextSelects += count;
    },
    releaseOne() {
      updateGates.shift()?.();
    },
    releaseAll() {
      while (updateGates.length) updateGates.shift()?.();
    },
    releaseSelects() {
      while (selectGates.length) selectGates.shift()?.();
    },
    async waitForUpdateHeld() {
      while (!updateGates.length) {
        await new Promise<void>((resolve) => updateWaiters.push(resolve));
      }
    },
    async waitForSelectHeld() {
      while (!selectGates.length) {
        await new Promise<void>((resolve) => selectWaiters.push(resolve));
      }
    },
    failNext(...errors: unknown[]) {
      nextErrors.push(...errors);
    },
    failNextSelect(...errors: unknown[]) {
      nextSelectErrors.push(...errors);
    },
    failOnCall(callNumber: number, error: unknown) {
      failByCall.set(callNumber, error);
    },
    get updateCalls() {
      return updateCalls;
    },
  };
}

it("coalesces overlapping async saves without overwriting newer in-memory state", async () => {
  const store = fakeDb();
  const rooms = new Rooms(store.db);
  const initial = makeRoom();
  await rooms.create(initial);

  store.hold(1);
  const s1: Room = { ...initial, match: { ...initial.match!, playtimeMs: 100 } };
  const s2: Room = { ...initial, match: { ...initial.match!, playtimeMs: 200 } };
  const s3: Room = { ...initial, match: { ...initial.match!, playtimeMs: 300 } };

  await rooms.saveAsync(s1);
  await rooms.saveAsync(s2);
  await rooms.saveAsync(s3);

  expect(rooms.get(initial.code)?.match?.playtimeMs).toBe(300);

  store.releaseAll();
  await rooms.drain();

  expect(store.updateCalls).toBe(2);
  expect(store.rows.get(initial.code)?.revision).toBe(3);
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(300);
  expect(rooms.get(initial.code)?.match?.playtimeMs).toBe(300);
});

it("reschedules the background writer if a move arrives during its completion microtask", async () => {
  for (let ticks = 0; ticks <= 4; ticks++) {
    const store = fakeDb();
    const rooms = new Rooms(store.db);
    const initial = makeRoom();
    await rooms.create(initial);

    store.hold(1);
    await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 100 } });
    // Release the first write and enqueue a second move at every microtask offset
    // around flushLoop completion without calling drain().
    store.releaseOne();
    for (let i = 0; i < ticks; i++) await Promise.resolve();
    await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 200 } });

    await Bun.sleep(5);
    expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(200);
    expect(store.rows.get(initial.code)?.revision).toBe(3);
  }
});

it("flushes in-flight background writes cleanly before a synchronous save", async () => {
  const store = fakeDb();
  const rooms = new Rooms(store.db);
  const initial = makeRoom();
  await rooms.create(initial);

  store.hold(1);
  const s1: Room = { ...initial, match: { ...initial.match!, playtimeMs: 100 } };
  const s2: Room = { ...initial, match: { ...initial.match!, playtimeMs: 200 } };
  const syncState: Room = { ...initial, match: { ...initial.match!, playtimeMs: 500 } };

  await rooms.saveAsync(s1);
  await rooms.saveAsync(s2);

  const saving = rooms.save(syncState);
  store.releaseOne();
  await saving;

  expect(store.updateCalls).toBe(2);
  expect(store.rows.get(initial.code)?.revision).toBe(3);
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(500);
});

it("resumes persisting acknowledged dirty moves when a synchronous handoff fails", async () => {
  const store = fakeDb();
  const rooms = new Rooms(store.db);
  const initial = makeRoom();
  await rooms.create(initial);

  store.hold(1);
  const s1: Room = { ...initial, match: { ...initial.match!, playtimeMs: 100 } };
  const s2: Room = { ...initial, match: { ...initial.match!, playtimeMs: 250 } };
  const rejectedSync: Room = { ...initial, match: { ...initial.match!, playtimeMs: 999 } };

  await rooms.saveAsync(s1);
  await rooms.saveAsync(s2);

  const boom = new Error("constraint violation");
  store.failOnCall(2, boom);
  const saving = rooms.save(rejectedSync);
  store.releaseOne();

  await expect(saving).rejects.toBe(boom);
  // Verify acknowledged move s2 persists automatically without calling drain().
  await Bun.sleep(5);

  // The rejected candidate was not written, and acknowledged move s2 was not stranded.
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(250);
  expect(store.rows.get(initial.code)?.revision).toBe(3);
});

it("reloads and rejects stale candidates when a background write hits a revision conflict", async () => {
  const store = fakeDb();
  const reloads: Array<{ previous: Room; latest: Room | undefined }> = [];
  const rooms = new Rooms(store.db, (previous, latest) => reloads.push({ previous, latest }));
  const initial = makeRoom();
  await rooms.create(initial);

  const external: Room = {
    ...initial,
    players: initial.players.map((p, i) => (i === 0 ? { ...p, name: "External" } : p)),
  };
  store.rows.set(initial.code, { code: initial.code, state: external, revision: 5 });

  store.hold(1);
  store.holdSelect(1);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 150 } });
  const syncAttempt = rooms.save({ ...initial, match: { ...initial.match!, playtimeMs: 250 } });
  store.releaseOne();
  await store.waitForSelectHeld();

  // drain() must also await conflict recovery running directly inside save().
  let drained = false;
  const draining = rooms.drain().then(() => {
    drained = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(drained).toBe(false);

  store.releaseSelects();
  await expect(syncAttempt).rejects.toBeInstanceOf(RoomConflict);
  await draining;
  expect(drained).toBe(true);
  expect(reloads).toHaveLength(1);
  expect(rooms.get(initial.code)?.players[0]?.name).toBe("External");
  expect(store.rows.get(initial.code)?.revision).toBe(5);
});

it("rejects a subsequent saveAsync on an already-conflicted room and awaits recovery in drain()", async () => {
  const store = fakeDb();
  const reloads: Array<{ previous: Room; latest: Room | undefined }> = [];
  const rooms = new Rooms(store.db, (previous, latest) => reloads.push({ previous, latest }));
  const initial = makeRoom();
  await rooms.create(initial);

  const external: Room = {
    ...initial,
    players: initial.players.map((p, i) => (i === 0 ? { ...p, name: "Recovered" } : p)),
  };
  store.rows.set(initial.code, { code: initial.code, state: external, revision: 9 });

  // Hold the conflict recovery SELECT so drain() must explicitly await it.
  store.holdSelect(1);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 100 } });
  let drained = false;
  const draining = rooms.drain().then(() => {
    drained = true;
  });
  await store.waitForSelectHeld();
  expect(drained).toBe(false);
  store.releaseSelects();
  await draining;
  expect(drained).toBe(true);
  expect(reloads).toHaveLength(1);
  expect(rooms.get(initial.code)?.players[0]?.name).toBe("Recovered");

  // Trigger a second conflict and call saveAsync directly while recovery is still pending.
  store.rows.set(initial.code, { code: initial.code, state: external, revision: 12 });
  store.hold(1);
  await rooms.saveAsync({
    ...rooms.get(initial.code)!,
    match: { ...initial.match!, playtimeMs: 200 },
  });
  store.holdSelect(1);
  store.releaseOne();
  await store.waitForSelectHeld();
  const nextMove = rooms.saveAsync({
    ...rooms.get(initial.code)!,
    match: { ...initial.match!, playtimeMs: 300 },
  });
  await expect(nextMove).rejects.toBeInstanceOf(RoomConflict);
  store.releaseSelects();
  await rooms.drain();
});

it("retries Drizzle-wrapped transient errors, stops for sync handoff during backoff, and drains failed dirty entries", async () => {
  const store = fakeDb();
  const reported: unknown[] = [];
  const rooms = new Rooms(store.db, undefined, (err) => reported.push(err), [5, 5]);
  const initial = makeRoom();
  await rooms.create(initial);

  const rawTransient = new SQL.PostgresError("offline", {
    code: "ERR_POSTGRES_CONNECTION_REFUSED",
  });
  const wrappedTransient = new DrizzleQueryError("update rooms", [], rawTransient);
  const wrappedPermanent = new DrizzleQueryError(
    "update rooms",
    [],
    new SQL.PostgresError("invalid syntax", { code: "ERR_POSTGRES_SERVER_ERROR", errno: "42601" }),
  );

  // Wrapped transient error retries and succeeds without reporting.
  store.failNext(wrappedTransient);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 111 } });
  await rooms.drain();
  expect(reported).toEqual([]);
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(111);

  // Wrapped permanent error does not retry and preserves the original error for reporting.
  store.failNext(wrappedPermanent);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 150 } });
  await rooms.drain();
  expect(reported).toEqual([wrappedPermanent]);
  // Calling drain() again retries the previously failed dirty entry and commits it.
  await rooms.drain();
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(150);

  // Synchronous save taking over while writeSnapshot is sleeping in retry backoff.
  let wakeSleep!: () => void;
  using sleep = spyOn(Bun, "sleep").mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        wakeSleep = resolve;
      }),
  );
  store.failNext(wrappedTransient);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 180 } });
  await Promise.resolve();
  await Promise.resolve();
  expect(sleep).toHaveBeenCalledTimes(1);
  const syncCommit = rooms.save({ ...initial, match: { ...initial.match!, playtimeMs: 400 } });
  wakeSleep();
  await syncCommit;
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(400);

  // Exhaust all retries, then verify the next move surfaces failure via synchronous save.
  sleep.mockRestore();
  reported.length = 0;
  store.failNext(wrappedTransient, wrappedTransient, wrappedTransient, wrappedTransient);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 222 } });
  await rooms.drain();
  expect(reported).toHaveLength(1);
  expect(reported[0]).toBe(wrappedTransient);

  await expect(
    rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 333 } }),
  ).rejects.toBe(wrappedTransient);
});

it("does not race an in-flight synchronous save during drain()", async () => {
  const store = fakeDb();
  const rooms = new Rooms(store.db);
  const initial = makeRoom();
  await rooms.create(initial);

  // Hold both the initial background write (s1) and the synchronous save write.
  store.hold(2);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 100 } });
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 200 } });

  const syncSaving = rooms.save({ ...initial, match: { ...initial.match!, playtimeMs: 500 } });
  // Let s1 finish so save() takes over and is now awaiting its own DB update.
  store.releaseOne();
  await store.waitForUpdateHeld();

  // drain() must await syncSaving instead of launching a competing background flush for s2.
  let drained = false;
  const draining = rooms.drain().then(() => {
    drained = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(drained).toBe(false);
  expect(store.updateCalls).toBe(2);

  store.releaseOne();
  await syncSaving;
  await draining;
  expect(drained).toBe(true);
  expect(store.updateCalls).toBe(2);
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(500);
  expect(store.rows.get(initial.code)?.revision).toBe(3);
});

it("keeps a conflicted room unwritable when synchronous conflict reload fails", async () => {
  const store = fakeDb();
  const reloads: Array<{ previous: Room; latest: Room | undefined }> = [];
  const rooms = new Rooms(store.db, (previous, latest) => reloads.push({ previous, latest }));
  const initial = makeRoom();
  await rooms.create(initial);

  const external: Room = {
    ...initial,
    players: initial.players.map((p, i) => (i === 0 ? { ...p, name: "Committed" } : p)),
  };
  store.rows.set(initial.code, { code: initial.code, state: external, revision: 4 });

  // First reload SELECT fails during a synchronous revision mismatch.
  const selectErr = new Error("transient select failure");
  store.failNextSelect(selectErr);
  await expect(
    rooms.save({ ...initial, match: { ...initial.match!, playtimeMs: 150 } }),
  ).rejects.toBe(selectErr);

  // The entry must stay marked conflicted so saveAsync refuses stale moves and retries reload.
  await expect(
    rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 250 } }),
  ).rejects.toBeInstanceOf(RoomConflict);
  expect(reloads).toHaveLength(1);
  expect(rooms.get(initial.code)?.players[0]?.name).toBe("Committed");
  expect(store.rows.get(initial.code)?.revision).toBe(4);
});

it("awaits a recovery write scheduled by a failed synchronous save even after a prior failedError", async () => {
  const store = fakeDb();
  const reported: unknown[] = [];
  const rooms = new Rooms(store.db, undefined, (err) => reported.push(err), []);
  const initial = makeRoom();
  await rooms.create(initial);

  // 1. Background save fails, leaving entry.failedError set while dirty.
  const initialErr = new Error("initial failure");
  store.failNext(initialErr);
  await rooms.saveAsync({ ...initial, match: { ...initial.match!, playtimeMs: 120 } });
  await Promise.resolve();
  await Promise.resolve();
  expect(reported).toEqual([initialErr]);

  // 2. A synchronous save starts and fails, scheduling a recovery background flush.
  const syncErr = new Error("sync failure");
  store.hold(2);
  store.failOnCall(2, syncErr);
  const syncAttempt = rooms.save({ ...initial, match: { ...initial.match!, playtimeMs: 500 } });
  await store.waitForUpdateHeld();

  // 3. drain() awaits the synchronous save and must stay pending until the recovery flush finishes.
  let drained = false;
  const draining = rooms.drain().then(() => {
    drained = true;
  });
  store.releaseOne();
  await expect(syncAttempt).rejects.toBe(syncErr);
  await store.waitForUpdateHeld();
  await Promise.resolve();
  await Promise.resolve();
  expect(drained).toBe(false);

  // 4. Releasing the recovery write lets drain() finish with the acknowledged move persisted.
  store.releaseOne();
  await draining;
  expect(drained).toBe(true);
  expect(store.rows.get(initial.code)?.state.match?.playtimeMs).toBe(120);
  expect(store.rows.get(initial.code)?.revision).toBe(2);
});
