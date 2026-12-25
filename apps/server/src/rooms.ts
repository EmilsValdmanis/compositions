import { and, eq } from "drizzle-orm";
import { consumeInvite, saveGame, schema, type Database, type Transaction } from "@compositions/db";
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
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const { rooms } = schema;

export class RoomConflict extends ClientError {
  constructor() {
    super("room_changed", "Conflicting room revision");
  }
}

export class Rooms {
  private readonly entries = new Map<string, { room: Room; revision: number }>();
  private readonly seats = new Map<string, string>();
  private readonly queue = new Serial();
  constructor(
    private readonly db: Database,
    private readonly onReload?: (previous: Room, latest: Room | undefined) => void,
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
  private async reload(previous: Room) {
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
    this.entries.set(code, { room, revision });
    for (const p of remaining(room)) this.seats.set(p.userId, code);
  }

  // Only transient presence and emotes may change without a new revision.
  updateLocal(room: Room) {
    const entry = this.entries.get(room.code)!;
    entry.room = room;
  }

  async create(room: Room) {
    await this.db.insert(rooms).values({ code: room.code, state: room });
    this.publish(room, 1);
  }

  // The final game and its reset are one commit. No client observes the
  // candidate before persistence, and a crash cannot strand a terminal room.
  async save(room: Room, change: Change = {}, now = Date.now()) {
    const { code, match } = room;
    const { revision, room: previous } = this.entries.get(code)!;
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
      await this.reload(previous);
      throw new RoomConflict();
    }
    this.publish(next, revision + 1);
    return next;
  }
}
