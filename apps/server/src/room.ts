import { z } from "zod";
import { activeSeat, gameOver, gameStateSchema, roundOver } from "@compositions/game";
import {
  MAX_PLAYERS,
  conclusion,
  dealChoice,
  endProposal,
  handOrder,
  mode,
  player,
  rematch,
  sessionWins,
  turnActivity,
} from "@compositions/protocol";

const seatSchema = z.object({
  userId: z.uuid(),
  playerId: z.uuid(),
  sessionId: z.uuid(),
  name: z.string().min(1),
  imageUrl: z.string(),
  activeEmote: player.shape.activeEmote,
  isGuest: player.shape.isGuest,
});
export type Seat = z.infer<typeof seatSchema>;

const match = z.object({
  id: z.uuid(),
  startedAt: z.int(),
  playtimeMs: z.int().nonnegative(),
  activeSince: z.int().optional(),
  game: gameStateSchema,
  activity: turnActivity.optional(),
  readyPlayerIds: z.uuid().array().max(MAX_PLAYERS).optional(),
  handOrders: z.record(z.uuid(), handOrder).optional(),
});
const roomSchema = z.object({
  code: z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/),
  players: seatSchema.array().min(1).max(MAX_PLAYERS),
  hostPlayerId: z.uuid(),
  lobbyMode: mode.optional(),
  pending: dealChoice.extend({ gameMode: mode }).optional(),
  match: match.optional(),
  rematch: rematch.optional(),
  sessionWins: sessionWins.optional(),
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
  const { match, players, pending, rematch } = room;
  const ready = match?.readyPlayerIds;
  const active = remaining(room);
  if (
    code !== room.code ||
    new Set(players.map((p) => p.userId)).size !== players.length ||
    new Set(players.map((p) => p.playerId)).size !== players.length ||
    !active.some((p) => p.playerId === room.hostPlayerId) ||
    (ready &&
      (pending ||
        match.game.phase !== roundOver ||
        ready.length >= active.length ||
        new Set(ready).size !== ready.length ||
        ready.some((id) => !active.some((p) => p.playerId === id)))) ||
    (players.some((player) => player.isGuest) &&
      (pending?.gameMode === "full" ||
        rematch?.gameMode === "full" ||
        match?.game.gameMode === "full")) ||
    (rematch &&
      (match ||
        pending ||
        players.length < 2 ||
        !players[rematch.dealerIndex] ||
        rematch.readyPlayerIds.length >= players.length ||
        new Set(rematch.readyPlayerIds).size !== rematch.readyPlayerIds.length ||
        rematch.readyPlayerIds.some((id) => !players.some((p) => p.playerId === id)))) ||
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

// The final snapshot and the next lobby both start from the pre-game tally.
export function finalWins(room: Room) {
  const game = room.match!.game;
  const winner = game.players[game.roundWinnerIndex];
  const wins = { ...room.sessionWins };
  if (winner) wins[winner.id] = (wins[winner.id] ?? 0) + 1;
  return wins;
}

export function resetRoom(room: Room): Room {
  const players = remaining(room);
  const match = room.match!;
  const dealer = room.players[activeSeat(match.game.players, match.game.dealerIndex)]!;
  return {
    sessionWins: players.length === room.players.length ? finalWins(room) : undefined,
    rematch:
      players.length > 1
        ? {
            gameId: match.id,
            gameMode: match.game.gameMode,
            dealerIndex: players.indexOf(dealer),
            readyPlayerIds: [],
          }
        : undefined,
    code: room.code,
    hostPlayerId: room.hostPlayerId,
    players,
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
