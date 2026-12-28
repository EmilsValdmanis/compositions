import { friendIds, socialStates, type Database } from "@compositions/db";
import { gameOver } from "@compositions/game";
import { ClientError, type GameEvent, type RoomSnapshot } from "@compositions/protocol";
import { gameView, publicRoom, remaining, type Room, type Seat } from "./room";
import type { Rooms } from "./rooms";

export interface Peer {
  userId: string;
  name: string;
  isGuest?: boolean;
  imageUrl: string;
  send: (text: string) => void;
}
export function send(peer: Peer, event: GameEvent) {
  peer.send(JSON.stringify(event));
}

function broadcast(peers: Iterable<Peer>, event: GameEvent) {
  const payload = JSON.stringify(event);
  for (const peer of peers) peer.send(payload);
}

export class Audience {
  readonly players = new Map<string, { peer: Peer; seat: Seat }>();
  private readonly spectators = new Map<string, Set<Peer>>();
  private readonly watching = new Map<Peer, { code: string; friendId: string }>();
  private readonly refreshVersions = new WeakMap<Peer, number>();
  // Ordinary moves share the roster. A new roster or restored room starts fresh.
  private readonly lastRoom = new WeakMap<Room["players"], RoomSnapshot>();
  constructor(
    private readonly rooms: Rooms,
    private readonly db: Database,
    private readonly report: (error: unknown) => void,
  ) {}

  online = (userId: string) => this.players.has(userId);

  private participants(room: Room) {
    const peers: Peer[] = [];
    for (const seat of remaining(room)) {
      const client = this.players.get(seat.userId);
      if (client) peers.push(client.peer);
    }
    return peers;
  }

  private presence = (userId: string) => {
    const online = this.online(userId);
    const match = online ? this.rooms.forUser(userId)?.match : undefined;
    return {
      online,
      activeGame: match ? { startedAt: new Date(match.startedAt).toISOString() } : undefined,
    };
  };

  async refresh(ids: string[]) {
    const versions = new Map<string, { peer: Peer; version: number }>();
    for (const id of new Set(ids)) {
      const player = this.players.get(id);
      if (!player) continue;
      const { peer } = player;
      const version = (this.refreshVersions.get(peer) ?? 0) + 1;
      this.refreshVersions.set(peer, version);
      versions.set(id, { peer, version });
    }
    if (!versions.size) return;
    try {
      const states = await socialStates(this.db, [...versions.keys()], this.presence);
      for (const [id, { peer, version }] of versions) {
        if (this.refreshVersions.get(peer) === version && this.players.get(id)?.peer === peer)
          send(peer, { type: "social_state", data: states.get(id)! });
      }
    } catch (error) {
      this.report(error);
    }
  }

  async changed(ids: string[], includeSelf = false) {
    try {
      const friends = await friendIds(this.db, ids);
      await this.refresh(includeSelf ? [...ids, ...friends] : friends);
    } catch (error) {
      this.report(error);
    }
  }

  private snapshot(room: Room) {
    const snapshot = publicRoom(room, this.online, this.spectators.get(room.code)?.size ?? 0);
    this.lastRoom.set(room.players, snapshot);
    return snapshot;
  }

  resync(previous: Room, latest: Room | undefined) {
    for (const peer of this.participants(previous)) {
      if (!this.rooms.forUser(peer.userId)) send(peer, { type: "left_room", data: {} });
    }
    if (!latest?.match || latest.match.id !== previous.match?.id) this.finish(previous.code);
    if (!latest) return;
    for (const seat of remaining(latest)) {
      const player = this.players.get(seat.userId);
      if (player && player.seat.playerId !== seat.playerId) {
        this.stop(player.peer);
        player.seat = seat;
        send(player.peer, {
          type: "connected",
          data: { sessionId: seat.sessionId, playerId: seat.playerId },
        });
      }
    }
    this.game(latest);
  }

  announce(room: Room, except?: Peer) {
    const snapshot = this.snapshot(room);
    const peers = [...this.participants(room), ...(this.spectators.get(room.code) ?? [])];
    broadcast(except ? peers.filter((peer) => peer !== except) : peers, {
      type: "room_state",
      data: { room: snapshot },
    });
    return snapshot;
  }

  // Serialize a live draft preview once for all other players and spectators.
  draft(room: Room) {
    const activity = room.match?.activity;
    if (!activity) return;
    const recipients: Peer[] = [];
    for (const seat of remaining(room)) {
      if (seat.playerId === activity.playerId) continue;
      const peer = this.players.get(seat.userId)?.peer;
      if (peer) recipients.push(peer);
    }
    const watching = this.spectators.get(room.code);
    if (watching?.size) recipients.push(...watching);
    if (!recipients.length) return;
    broadcast(recipients, {
      type: "draft_update",
      data: {
        playerId: activity.playerId,
        round: activity.round,
        turnNumber: activity.turnNumber,
        draftCompositions: activity.draftCompositions ?? [],
      },
    });
  }

  // Build each private hand separately. The spectator payload has no
  // viewer id and can be serialized once for the entire audience.
  game(room: Room, { target }: { target?: Peer } = {}) {
    const { match, code } = room;
    if (!match) {
      this.announce(room);
      return;
    }
    // On reconnect and spectate, only the other peers need a separate room
    // update. Keep the terminal room notification as a fallback if a client
    // disconnects before receiving the final game snapshot.
    const previous = this.lastRoom.get(room.players);
    const snapshot =
      target || match.game.phase === gameOver ? this.announce(room, target) : this.snapshot(room);
    // Compare the public projection once, including presence and timed expirations.
    const update =
      !target && snapshot.phase === "in_progress" && Bun.deepEquals(previous, snapshot)
        ? undefined
        : snapshot;
    for (const seat of remaining(room)) {
      const peer = this.players.get(seat.userId)?.peer;
      if (peer && (!target || peer === target))
        send(peer, {
          type: "game_state",
          data: { room: update, game: gameView(match, seat.playerId) },
        });
    }
    const watching = this.spectators.get(code);
    if (watching?.size && (!target || watching.has(target)))
      broadcast(target ? [target] : watching, {
        type: "game_state",
        data: { room: update, game: gameView(match), spectating: true },
      });
  }

  spectate(peer: Peer, friendId: string) {
    if (this.rooms.forUser(peer.userId)) throw new ClientError("spectate_while_in_room");
    const room = this.rooms.forUser(friendId);
    if (!this.online(friendId) || !room?.match) throw new ClientError("friend_not_in_game");
    this.stop(peer);
    const spectators = this.spectators.get(room.code) ?? new Set<Peer>();
    spectators.add(peer);
    this.spectators.set(room.code, spectators);
    this.watching.set(peer, { code: room.code, friendId });
    this.game(room, { target: peer });
  }

  stop(peer: Peer) {
    const watching = this.watching.get(peer);
    if (!watching) return;
    this.watching.delete(peer);
    const viewers = this.spectators.get(watching.code);
    viewers?.delete(peer);
    if (!viewers?.size) this.spectators.delete(watching.code);
    const room = this.rooms.get(watching.code);
    if (room) this.announce(room);
  }

  unfriend(userId: string, friendId: string) {
    const peer = this.players.get(userId)?.peer;
    if (peer && this.watching.get(peer)?.friendId === friendId) {
      this.stop(peer);
      send(peer, { type: "spectating_ended", data: {} });
    }
  }

  finish(code: string) {
    const watching = this.spectators.get(code);
    if (!watching) return;
    for (const peer of watching) this.watching.delete(peer);
    this.spectators.delete(code);
    broadcast(watching, { type: "spectating_ended", data: {} });
  }
}
