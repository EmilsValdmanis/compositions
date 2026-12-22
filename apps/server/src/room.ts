import { z } from "zod";
import { gameOver, gameStateSchema, snapshot } from "@compositions/game";
import {
  conclusion,
  dealChoice,
  endProposal,
  mode,
  player,
  turnActivity,
  type RoomSnapshot,
  type GameSnapshot,
} from "@compositions/protocol";

const seatSchema = z.object({
  userId: z.uuid(),
  playerId: z.uuid(),
  sessionId: z.uuid(),
  name: z.string().min(1),
  imageUrl: z.string(),
  activeEmote: player.shape.activeEmote,
});
export type Seat = z.infer<typeof seatSchema>;

const match = z.object({
  id: z.uuid(),
  startedAt: z.int(),
  playtimeMs: z.int().nonnegative(),
  activeSince: z.int().optional(),
  game: gameStateSchema,
  activity: turnActivity.optional(),
});
const roomSchema = z.object({
  code: z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/),
  players: seatSchema.array().min(1).max(4),
  hostPlayerId: z.uuid(),
  pending: dealChoice.extend({ gameMode: mode }).optional(),
  match: match.optional(),
  proposal: endProposal
    .extend({ reportId: z.uuid().optional(), expiresAt: z.iso.datetime() })
    .optional(),
  conclusion: conclusion.optional(),
  cooldownUntil: z.int().optional(),
  reportCooldowns: z.record(z.uuid(), z.int()),
});
export type Room = z.infer<typeof roomSchema>;
export type Online = (userId: string) => boolean;
export type Match = z.infer<typeof match>;

export function newRoom(code: string, host: Seat): Room {
  return { code, players: [host], hostPlayerId: host.playerId, reportCooldowns: {} };
}

export function remaining(room: Room) {
  return room.players.filter((_, seat) => !room.match?.game.players[seat]?.forfeited);
}

export function restoredRoom(code: string, state: unknown) {
  const room = roomSchema.parse(state);
  const { match, players, pending } = room;
  if (
    code !== room.code ||
    new Set(players.map((p) => p.userId)).size !== players.length ||
    new Set(players.map((p) => p.playerId)).size !== players.length ||
    !remaining(room).some((p) => p.playerId === room.hostPlayerId) ||
    (pending &&
      (!players[pending.dealerIndex] ||
        players[pending.chooserIndex]?.playerId !== pending.chooserPlayerId)) ||
    (match &&
      (match.game.phase === gameOver ||
        match.game.players.length !== players.length ||
        match.game.players.some((p, i) => p.id !== players[i]!.playerId)))
  )
    throw new Error("Inconsistent persisted room " + code);
  // All sockets start offline. Never count downtime as playtime.
  if (match) delete match.activeSince;
  return room;
}

export function resetRoom(room: Room): Room {
  return {
    code: room.code,
    hostPlayerId: room.hostPlayerId,
    players: remaining(room),
    reportCooldowns: room.reportCooldowns,
  };
}

export function trackTime(room: Room, online: Online, now: number) {
  const match = room.match;
  if (!match) return room;
  const elapsed =
    match.activeSince === undefined
      ? 0
      : Math.min(15 * 60 * 1000, Math.max(0, now - match.activeSince));
  const active = match.game.phase !== gameOver && remaining(room).every((p) => online(p.userId));
  return {
    ...room,
    match: {
      ...match,
      playtimeMs: match.playtimeMs + elapsed,
      activeSince: active ? now : undefined,
    },
  };
}

const phases = ["lobby", "in_progress", "round_over", "game_over"] as const;
export function publicRoom(
  room: Room,
  online: Online,
  spectatorCount: number,
  now = Date.now(),
): RoomSnapshot {
  const { pending, proposal, match, hostPlayerId } = room;
  const game = match?.game;
  return {
    code: room.code,
    phase: phases[game?.phase ?? 0],
    gameMode: pending?.gameMode ?? game?.gameMode ?? "full",
    hostPlayerId,
    dealerIndex: game?.dealerIndex,
    spectatorCount,
    pendingDealChoice: pending && {
      dealerIndex: pending.dealerIndex,
      chooserIndex: pending.chooserIndex,
      chooserPlayerId: pending.chooserPlayerId,
    },
    endProposal:
      proposal && Date.parse(proposal.expiresAt) > now ? endProposal.parse(proposal) : undefined,
    conclusion: room.conclusion,
    players: room.players.map(({ userId, playerId, name, imageUrl, activeEmote }, seat) => {
      const forfeited = game?.players[seat]?.forfeited ?? false;
      return {
        userId,
        playerId,
        name,
        imageUrl,
        seat,
        isHost: playerId === hostPlayerId,
        connected: !forfeited && online(userId),
        canReconnect: !forfeited,
        forfeited,
        activeEmote:
          !forfeited && activeEmote && Date.parse(activeEmote.expiresAt) > now
            ? activeEmote
            : undefined,
      };
    }),
  };
}

export function gameView(match: Match, viewerId?: string): GameSnapshot {
  const view = snapshot(match.game, viewerId);
  if (match.activity && match.activity.playerId !== viewerId) view.turnActivity = match.activity;
  return view;
}
