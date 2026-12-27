import { inArray } from "drizzle-orm";
import {
  schema,
  consumeInvite,
  getInvite,
  inviteFriend,
  removeFriend,
  requestFriend,
  requireFriend,
  respondFriend,
  type Database,
} from "@compositions/db";
import { gameOver, inProgress, roundOver } from "@compositions/game";
import {
  MAX_PLAYERS,
  ClientError,
  emptySocialState,
  type Command,
  type SocialCommand,
} from "@compositions/protocol";
import { Audience, send, type Peer } from "./audience";
import type { Limits } from "./limits";
import { newRoom, trackTime, type Seat } from "./room";
import { RoomConflict, Rooms, Serial } from "./rooms";
import { join, transition, type RoomCommand } from "./transition";

const asyncMoves = new Set<RoomCommand["type"]>(["draw", "play", "play_and_discard", "discard"]);

function success(peer: Peer, cmd: Command, playerId: string) {
  send(peer, {
    type: "action_result",
    data: { action: cmd.type, ok: true, playerId, requestId: cmd.requestId },
  });
}

// Commands for the same identity serialize before entering a room queue.
// This also protects simultaneous joins into different rooms and reconnects.
export class Lobby {
  private readonly users = new Serial();
  private readonly rooms: Rooms;
  private readonly audience: Audience;
  private readonly notifications = new Set<Promise<void>>();
  constructor(
    private readonly db: Database,
    private readonly limits: Limits,
    report: (error: unknown) => void,
  ) {
    this.rooms = new Rooms(
      db,
      (previous, latest) => {
        const current = latest && trackTime(latest, this.audience.online, Date.now());
        if (current) this.rooms.updateLocal(current);
        this.audience.resync(previous, current);
      },
      report,
    );
    this.audience = new Audience(this.rooms, db, report);
  }

  restore() {
    return this.rooms.restore();
  }

  // Presence is derived from committed state. A friend's social queries
  // should never hold up a reconnect or a first draw on this socket.
  private notify(ids: string[], includeSelf = false) {
    const task = this.audience.changed(ids, includeSelf);
    this.notifications.add(task);
    void task.then(() => this.notifications.delete(task));
  }

  async drain() {
    await Promise.all([this.rooms.drain(), ...this.notifications]);
  }

  // A guest has no way to sign back in after the last session expires.
  // Temporary disconnects keep their seat. Permanent expiry uses the normal
  // leave or forfeit transition, including host transfer and scoring.
  async releaseExpiredGuests() {
    const guests = this.rooms.guestSeats();
    if (!guests.length) return;
    const sessions = await this.db
      .select({ id: schema.session.userId })
      .from(schema.session)
      .where(
        inArray(
          schema.session.userId,
          guests.map((g) => g.userId),
        ),
      );
    const live = new Set(sessions.map((s) => s.id));
    for (const seat of guests) {
      if (!live.has(seat.userId)) await this.releaseGuest(seat.userId);
    }
  }

  releaseGuest(userId: string) {
    return this.users.run(userId, async () => {
      const current = this.rooms.forUser(userId);
      const seat = current?.players.find((p) => p.userId === userId && p.isGuest);
      if (seat) await this.play(seat);
    });
  }

  connect(peer: Peer) {
    const { userId } = peer;
    return this.users.run(userId, async () => {
      try {
        await this.attach(peer);
      } catch (error) {
        // A retiring server may have checkpointed a disconnect after startup.
        // Retry only the handshake, once, resolving the seat again after reload.
        if (!(error instanceof RoomConflict)) throw error;
        await this.attach(peer);
      }
      // Guest clients still need their own identity, but have no friends or invites to load.
      if (peer.isGuest) send(peer, { type: "social_state", data: emptySocialState(userId) });
      else this.notify([userId], true);
    });
  }

  private async attach(peer: Peer) {
    const { userId, name, imageUrl, isGuest } = peer;
    const current = this.audience.players.get(userId);
    const existing = this.rooms.forUser(userId);
    const register = (prior = current?.seat) => {
      const sessionId = prior?.sessionId ?? crypto.randomUUID();
      const playerId = prior?.playerId ?? crypto.randomUUID();
      const seat = { userId, name, imageUrl, isGuest, sessionId, playerId };
      if (current) this.audience.stop(current.peer);
      this.audience.players.set(userId, { peer, seat });
      send(peer, { type: "connected", data: { sessionId, playerId } });
    };
    if (!existing) return register();
    await this.rooms.run(existing.code, async (room) => {
      // Another reconnect may have refreshed the room while we were queued.
      if (this.rooms.forUser(userId) !== room) return register();
      const players = room.players.map((p) => (p.userId === userId ? { ...p, name, imageUrl } : p));
      const next = trackTime(
        { ...room, players },
        (id) => id === userId || this.audience.online(id),
        Date.now(),
      );
      await this.rooms.save(next);
      register(players.find((p) => p.userId === userId));
      this.audience.game(next, { target: peer });
    });
  }

  disconnect(peer: Peer) {
    const { userId } = peer;
    return this.users.run(userId, async () => {
      this.audience.stop(peer);
      if (this.audience.players.get(userId)?.peer !== peer) return;
      this.audience.players.delete(userId);
      const existing = this.rooms.forUser(userId);
      try {
        if (existing)
          await this.rooms.run(existing.code, async (room) => {
            const next = trackTime(room, this.audience.online, Date.now());
            try {
              if (room.match) {
                // Disconnection is final even when the clock checkpoint fails.
                this.rooms.updateLocal(next);
                await this.rooms.save(next);
              }
            } catch (error) {
              if (!(error instanceof RoomConflict)) throw error;
            } finally {
              // A conflict has already published the newer snapshot.
              if (this.rooms.get(room.code) === next) this.audience.announce(next);
            }
          });
      } finally {
        if (!peer.isGuest) this.notify([userId]);
      }
    });
  }

  handle(peer: Peer, cmd: Exclude<Command, { type: "connect" }>) {
    return this.users.run(peer.userId, async () => {
      const player = this.audience.players.get(peer.userId);
      if (player?.peer !== peer) throw new ClientError("session_not_found");
      const { seat } = player;
      switch (cmd.type) {
        case "create_room": {
          if (!this.limits.allow("create_room", peer.userId))
            throw new ClientError("rate_limit_exceeded");
          if (this.rooms.forUser(peer.userId)) throw new ClientError("already_in_room");
          const room = newRoom(this.rooms.generateCode(), seat);
          await this.rooms.create(room);
          this.audience.stop(peer);
          this.audience.announce(room);
          return;
        }
        case "join_room":
          if (!this.limits.allow("join_room", peer.userId))
            throw new ClientError("rate_limit_exceeded");
          return this.enter(peer, seat, cmd.data.roomCode);
        case "send_friend_request":
        case "respond_friend_request":
        case "remove_friend":
        case "send_game_invite":
        case "respond_game_invite":
        case "spectate_game":
        case "stop_spectating":
          if (peer.isGuest) throw new ClientError("guest_social");
          return this.social(peer, seat, cmd);
        default:
          return this.play(seat, { peer, cmd });
      }
    });
  }

  private async enter(peer: Peer, seat: Seat, code: string, inviteId?: string) {
    if (this.rooms.forUser(peer.userId)) throw new ClientError("already_in_room");
    await this.rooms.run(code.trim().toUpperCase(), async (room) => {
      const next = join(room, seat);
      await this.rooms.save(next, {
        invite: inviteId ? { recipientId: peer.userId, id: inviteId } : undefined,
      });
      this.audience.stop(peer);
      this.audience.announce(next);
    });
  }

  private async play(seat: Seat, request?: { peer: Peer; cmd: RoomCommand }) {
    const current = this.rooms.forUser(seat.userId);
    if (!current) throw new ClientError("join_room_first");
    const friends = await this.rooms.run(current.code, async (previous) => {
      const now = Date.now();
      // Resolve an expired guest's departure inside the room queue. A deal
      // or the last vote to finish the game could have committed ahead of us.
      const cmd: RoomCommand =
        request?.cmd ??
        (previous.match ? { type: "forfeit_game", data: {} } : { type: "leave_room", data: {} });
      const { room, report } = transition(previous, seat, cmd, this.audience.online, now);
      if (cmd.type === "set_hand_order") {
        // Private presentation only. The next normal save checkpoints it.
        this.rooms.updateLocal(room);
        return;
      }
      if (cmd.type === "send_emote") {
        this.rooms.updateLocal(room);
        this.audience.announce(room);
        return;
      }
      if (cmd.type === "draft_update") {
        if (
          Bun.deepEquals(previous.match?.activity?.draftCompositions ?? [], cmd.data.compositions)
        )
          return;
        this.rooms.updateLocal(room);
        this.audience.draft(room);
        return;
      }
      const result = trackTime(room, this.audience.online, now);
      const phase = result.match?.game.phase;
      const checkpoint =
        cmd.type === "choose_dealing" ||
        cmd.type === "forfeit_game" ||
        (phase === roundOver && previous.match?.game.phase !== roundOver);
      const useAsync = !report && !checkpoint && phase === inProgress && asyncMoves.has(cmd.type);
      const next = useAsync
        ? await this.rooms.saveAsync(result)
        : await this.rooms.save(result, { report, checkpoint }, now);
      if (cmd.type === "leave_room") {
        if (request) send(request.peer, { type: "left_room", data: {} });
        if (next.players.length) this.audience.announce(next);
        return;
      }
      if (cmd.type === "start_game" || cmd.type === "set_game_mode") {
        this.audience.announce(next);
        return;
      }
      if (cmd.type !== "choose_dealing") {
        const participants = new Set(this.audience.participants(result));
        if (request) participants.add(request.peer);
        for (const target of participants) success(target, cmd, seat.playerId);
      }
      if (
        phase !== gameOver &&
        (cmd.type === "set_next_round_ready" ||
          cmd.type === "request_end_game" ||
          cmd.type === "report_issue" ||
          cmd.type === "vote_end_game")
      )
        this.audience.announce(result);
      else this.audience.game(result);
      if (phase === gameOver) {
        this.audience.finish(room.code);
        this.audience.announce(next);
      }
      if (cmd.type === "forfeit_game" && request)
        send(request.peer, { type: "left_room", data: {} });
      if (
        phase === gameOver ||
        (cmd.type === "choose_dealing" && !previous.match) ||
        cmd.type === "forfeit_game"
      )
        return room.players.filter((p) => !p.isGuest).map((p) => p.userId);
    });
    if (friends?.length) this.notify(friends);
  }

  private async social(peer: Peer, seat: Seat, cmd: SocialCommand) {
    const id = peer.userId;
    let refresh: string[] = [];
    switch (cmd.type) {
      case "send_friend_request":
        await requestFriend(this.db, id, cmd.data.userId);
        refresh = [id, cmd.data.userId];
        break;
      case "respond_friend_request":
        refresh = [id, await respondFriend(this.db, id, cmd.data.requestId, cmd.data.accept)];
        break;
      case "remove_friend": {
        const other = cmd.data.userId;
        await removeFriend(this.db, id, other);
        this.audience.unfriend(id, other);
        this.audience.unfriend(other, id);
        refresh = [id, other];
        break;
      }
      case "send_game_invite": {
        const other = cmd.data.userId;
        if (!this.audience.online(other)) throw new ClientError("friend_unavailable");
        const current = this.rooms.forUser(id);
        if (!current) throw new ClientError("join_room_first");
        await this.rooms.run(current.code, async (room) => {
          if (room.match || room.pending) throw new ClientError("game_already_started");
          if (room.players.length >= MAX_PLAYERS) throw new ClientError("room_full");
          await inviteFriend(this.db, id, other, room.code);
        });
        refresh = [other];
        break;
      }
      case "respond_game_invite": {
        const { inviteId, accept } = cmd.data;
        const invite = accept
          ? await getInvite(this.db, id, inviteId)
          : await consumeInvite(this.db, id, inviteId);
        if (accept) await this.enter(peer, seat, invite.roomCode, inviteId);
        refresh = [id, invite.senderId];
        break;
      }
      case "spectate_game":
        await requireFriend(this.db, id, cmd.data.userId);
        this.audience.spectate(peer, cmd.data.userId);
        break;
      case "stop_spectating":
        this.audience.stop(peer);
        send(peer, { type: "spectating_ended", data: {} });
        break;
    }
    await this.audience.refresh(refresh);
    success(peer, cmd, cmd.type === "stop_spectating" ? "" : id);
  }
}
