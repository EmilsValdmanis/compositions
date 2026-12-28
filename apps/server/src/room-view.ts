import {
  applyHandEntryOrder,
  gameOver,
  inProgress,
  keyedCards,
  roundOver,
  snapshot,
} from "@compositions/game";
import { endProposal, type RoomSnapshot, type GameSnapshot } from "@compositions/protocol";
import { type Room, type Online, type Match, finalWins } from "./room";

const phases = {
  0: "lobby",
  [inProgress]: "in_progress",
  [roundOver]: "round_over",
  [gameOver]: "game_over",
} as const;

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
    gameMode:
      pending?.gameMode ??
      game?.gameMode ??
      (room.players.some((p) => p.isGuest)
        ? "quick"
        : (room.lobbyMode ?? room.rematch?.gameMode ?? "full")),
    rematch: room.rematch,
    sessionWins: game?.phase === gameOver && room.sessionWins ? finalWins(room) : undefined,
    nextRound:
      match && match.game.phase === roundOver && !pending
        ? { gameId: match.id, round: match.game.round, readyPlayerIds: match.readyPlayerIds ?? [] }
        : undefined,
    hostPlayerId,
    dealerIndex: game?.dealerIndex,
    spectatorCount,
    pendingDealChoice: pending && {
      dealerIndex: pending.dealerIndex,
      chooserIndex: pending.chooserIndex,
      chooserPlayerId: pending.chooserPlayerId,
      fromVote: pending.fromVote,
    },
    endProposal:
      proposal && Date.parse(proposal.expiresAt) > now ? endProposal.parse(proposal) : undefined,
    conclusion: room.conclusion,
    players: room.players.map(
      ({ userId, playerId, name, imageUrl, activeEmote, isGuest }, seat) => {
        const forfeited = game?.players[seat]?.forfeited ?? false;
        return {
          userId: isGuest ? undefined : userId,
          isGuest,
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
      },
    ),
  };
}

export function gameView(match: Match, viewerId?: string): GameSnapshot {
  const view = snapshot(match.game, viewerId);
  // Only revealed hands have a player.hand. Live moves keep their original indices.
  if (match.handOrders) {
    for (const player of view.players) {
      const order = match.handOrders[player.playerId];
      if (player.hand && order)
        player.hand = applyHandEntryOrder(keyedCards(player.hand), order).map(({ card }) => card);
    }
  }
  if (match.activity && match.activity.playerId !== viewerId) view.turnActivity = match.activity;
  return view;
}
