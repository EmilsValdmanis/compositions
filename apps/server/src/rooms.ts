import { and, eq } from "drizzle-orm";
import {
  consumeInvite,
  isDatabaseUnavailable,
  saveGame,
  schema,
  type Database,
  type Transaction,
} from "@compositions/db";
import { gameOver } from "@compositions/game";
import { ClientError } from "@compositions/protocol";
import { remaining, resetRoom, restoredRoom, type Room } from "./room";
import type { Report } from "./transition";

// Queue work on the same user or room while independent games keep moving.
// A rejected command must not poison the queue for the next command.
export class Serial {
  private tails = new Map<string, Promise<void>>();
  run<T>(key: string, fn: () => Promise<T>) {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const result = previous.then(fn);
    const cleanup = () => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    };
    const tail = result.then(cleanup, cleanup);
    this.tails.set(key, tail);
    return result;
  }
}

type Change = {
  checkpoint?: boolean;
  report?: Report;
  invite?: { recipientId: string; id: string };
};
type Entry = {
  room: Room;
  persistedRevision: number;
  generation: number;
  persistedGeneration: number;
  inFlight?: Promise<void>;
  syncInFlight?: Promise<void>;
  syncPending: boolean;
  conflict: boolean;
  failedError?: unknown;
};
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const { rooms } = schema;
const defaultRetryDelays = [150, 400, 1000] as const;

export class RoomConflict extends ClientError {
  constructor() {
    super("room_changed", "Conflicting room revision");
  }
}

export class Rooms {
  private readonly entries = new Map<string, Entry>();
  private readonly seats = new Map<string, string>();
  private readonly queue = new Serial();
  private readonly recoveries = new Set<Promise<void>>();
  constructor(
    private readonly db: Database,
    private readonly onReload?: (previous: Room, latest: Room | undefined) => void,
    private readonly report: (error: unknown) => void = () => {},
    private readonly retryDelays: readonly number[] = defaultRetryDelays,
  ) {}

  async restore() {
    for (const row of await this.db.select().from(rooms)) this.restoreRow(row);
  }

  private restoreRow({ code, state, revision }: typeof rooms.$inferSelect) {
    const room = restoredRoom(code, state);
    for (const player of remaining(room)) {
      const other = this.seats.get(player.userId);
      if (other && other !== code) throw new Error("Duplicate active seat in persisted rooms");
    }
    this.publish(room, revision);
  }

  // Still inside the room queue. Discard the failed candidate, including
  // any new seats, and load only committed state before the next command.
  private reload(previous: Room) {
    const task = this.reloadRow(previous);
    const tracked = task.catch(() => {});
    this.recoveries.add(tracked);
    void tracked.finally(() => this.recoveries.delete(tracked));
    return task;
  }

  private async reloadRow(previous: Room) {
    const { code } = previous;
    const [row] = await this.db.select().from(rooms).where(eq(rooms.code, code));
    if (row) this.restoreRow(row);
    else {
      this.clearSeats(previous);
      this.entries.delete(code);
    }
    this.onReload?.(previous, this.get(code));
  }

  generateCode() {
    let code: string;
    do {
      const bytes = crypto.getRandomValues(new Uint8Array(6));
      code = Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
    } while (this.entries.has(code));
    return code;
  }

  guestSeats() {
    return Array.from(this.entries.values()).flatMap(({ room }) =>
      remaining(room).filter((p) => p.isGuest),
    );
  }

  forUser(userId: string) {
    const code = this.seats.get(userId);
    return code ? this.get(code) : undefined;
  }
  get(code: string) {
    return this.entries.get(code)?.room;
  }

  run<T>(code: string, fn: (room: Room) => Promise<T>) {
    return this.queue.run(code, async () => {
      const room = this.get(code);
      if (!room) throw new ClientError("room_not_found");
      return fn(room);
    });
  }

  private clearSeats(room: Room) {
    for (const p of remaining(room)) this.seats.delete(p.userId);
  }

  private publish(room: Room, revision: number) {
    const { code } = room;
    const previous = this.get(code);
    if (previous) this.clearSeats(previous);
    if (!room.players.length) {
      this.entries.delete(code);
      return;
    }
    this.entries.set(code, {
      room,
      persistedRevision: revision,
      generation: 0,
      persistedGeneration: 0,
      syncPending: false,
      conflict: false,
    });
    for (const p of remaining(room)) this.seats.set(p.userId, code);
  }

  // Only transient presence, drafts and emotes may change without a new revision.
  updateLocal(room: Room) {
    const entry = this.entries.get(room.code)!;
    entry.room = room;
  }

  async create(room: Room) {
    await this.db.insert(rooms).values({ code: room.code, state: room });
    this.publish(room, 1);
  }

  // Publish an in-round move immediately and coalesce Postgres writes in the
  // background. A crash or revision conflict may roll back an already
  // acknowledged mid-round move; checkpoints and terminal transitions remain
  // synchronous and transactional.
  async saveAsync(room: Room) {
    const entry = this.entries.get(room.code)!;
    if (entry.conflict) {
      await this.reload(entry.room);
      throw new RoomConflict();
    }
    if (entry.failedError) return this.save(room);
    entry.room = room;
    entry.generation++;
    this.scheduleFlush(room.code, entry);
    return room;
  }

  private scheduleConflictRecovery(code: string, entry: Entry) {
    const task = this.queue
      .run(code, async () => {
        if (this.entries.get(code) === entry && entry.conflict) await this.reload(entry.room);
      })
      .catch(this.report);
    this.recoveries.add(task);
    void task.finally(() => this.recoveries.delete(task));
  }

  private scheduleFlush(code: string, entry: Entry) {
    if (entry.inFlight) return;
    entry.inFlight = this.flushLoop(code, entry);
  }

  private async writeSnapshot(code: string, entry: Entry, snapshot: Room, expectedRev: number) {
    const guard = and(eq(rooms.code, code), eq(rooms.revision, expectedRev));
    for (let attempt = 0; ; attempt++) {
      try {
        const [row] = await this.db
          .update(rooms)
          .set({ state: snapshot, revision: expectedRev + 1 })
          .where(guard)
          .returning({ code: rooms.code });
        return { ok: true as const, saved: row };
      } catch (error) {
        const delay = this.retryDelays[attempt];
        if (
          delay === undefined ||
          !isDatabaseUnavailable(error) ||
          this.entries.get(code) !== entry ||
          entry.syncPending
        ) {
          return { ok: false as const, error };
        }
        await Bun.sleep(delay);
        if (this.entries.get(code) !== entry || entry.syncPending) {
          return { ok: false as const, error };
        }
      }
    }
  }

  private async flushLoop(code: string, entry: Entry) {
    try {
      while (
        this.entries.get(code) === entry &&
        entry.persistedGeneration < entry.generation &&
        !entry.conflict &&
        !entry.syncPending
      ) {
        const targetGen = entry.generation;
        const snapshot = entry.room;
        const expectedRev = entry.persistedRevision;
        const result = await this.writeSnapshot(code, entry, snapshot, expectedRev);
        if (this.entries.get(code) !== entry) return;
        if (!result.ok) {
          entry.failedError = result.error;
          this.report(result.error);
          return;
        }
        if (!result.saved) {
          entry.conflict = true;
          if (!entry.syncPending) this.scheduleConflictRecovery(code, entry);
          return;
        }
        entry.persistedRevision = expectedRev + 1;
        entry.persistedGeneration = targetGen;
        entry.failedError = undefined;
      }
    } finally {
      entry.inFlight = undefined;
    }
  }

  async drain() {
    while (true) {
      const pending: Promise<void>[] = [...this.recoveries];
      for (const [code, entry] of this.entries) {
        if (entry.syncInFlight) {
          pending.push(entry.syncInFlight);
          continue;
        }
        if (entry.conflict) continue;
        if (!entry.inFlight && entry.persistedGeneration < entry.generation) {
          entry.failedError = undefined;
          this.scheduleFlush(code, entry);
        }
        if (entry.inFlight) pending.push(entry.inFlight);
      }
      if (!pending.length) return;
      await Promise.all(pending);
      // Stop looping if remaining dirty entries failed again during shutdown.
      const retryable =
        this.recoveries.size > 0 ||
        [...this.entries.values()].some(
          (entry) =>
            entry.syncInFlight ||
            entry.inFlight ||
            (!entry.conflict && !entry.failedError && entry.persistedGeneration < entry.generation),
        );
      if (!retryable) return;
    }
  }

  // The final game and its reset are one commit. No client observes the
  // candidate before persistence, and a crash cannot strand a terminal room.
  async save(room: Room, change: Change = {}, now = Date.now()) {
    const entry = this.entries.get(room.code)!;
    const task = this.saveSync(entry, room, change, now);
    const tracked = task.then(
      () => {},
      () => {},
    );
    entry.syncInFlight = tracked;
    try {
      return await task;
    } finally {
      entry.syncInFlight = undefined;
    }
  }

  private async saveSync(entry: Entry, room: Room, change: Change, now: number) {
    const { code, match } = room;
    entry.syncPending = true;
    try {
      if (entry.inFlight) await entry.inFlight;
      if (this.entries.get(code) !== entry || entry.conflict) {
        if (this.entries.get(code) === entry && entry.conflict) await this.reload(entry.room);
        throw new RoomConflict();
      }
      const revision = entry.persistedRevision;
      const previous = entry.room;
      const finished = match?.game.phase === gameOver;
      const next = finished ? resetRoom(room) : room;
      const guard = and(eq(rooms.code, code), eq(rooms.revision, revision));
      const store = async (executor: Database | Transaction) => {
        const [saved] = next.players.length
          ? await executor
              .update(rooms)
              .set({ state: next, revision: revision + 1 })
              .where(guard)
              .returning({ code: rooms.code })
          : await executor.delete(rooms).where(guard).returning({ code: rooms.code });
        return saved;
      };

      const transactional = change.report || change.invite || change.checkpoint || finished;
      const saved = !transactional
        ? await store(this.db)
        : await this.db.transaction(async (tx) => {
            const updated = await store(tx);
            if (!updated) return;
            if (change.invite) await consumeInvite(tx, change.invite.recipientId, change.invite.id);
            if (change.report) await tx.insert(schema.reports).values(change.report);
            if (match && (finished || change.checkpoint))
              await saveGame(
                tx,
                {
                  ...match,
                  roomCode: code,
                  players: room.players,
                  conclusion: room.conclusion,
                },
                now,
              );
            return updated;
          });
      if (!saved) {
        entry.conflict = true;
        await this.reload(previous);
        throw new RoomConflict();
      }
      this.publish(next, revision + 1);
      return next;
    } catch (error) {
      entry.syncPending = false;
      if (
        this.entries.get(code) === entry &&
        entry.persistedGeneration < entry.generation &&
        !entry.conflict
      ) {
        this.scheduleFlush(code, entry);
      }
      throw error;
    } finally {
      entry.syncPending = false;
    }
  }
}
