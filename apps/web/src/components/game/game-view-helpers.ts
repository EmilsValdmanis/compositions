import { type PlayerSnapshot, type RoomSnapshot } from "@compositions/protocol";

export function playerById(players: PlayerSnapshot[], playerId?: string) {
  return players.find((player) => player.playerId === playerId) ?? null;
}

export function playersForResults(resultRoom: RoomSnapshot | null, liveRoom: RoomSnapshot | null) {
  if (resultRoom && liveRoom?.code === resultRoom.code) {
    // A seat can leave or be filled by someone new while others read the
    // scores. Keep the participants and seat numbers of the completed game.
    return resultRoom.players.map((player) => {
      const live = liveRoom.players.find((p) => p.playerId === player.playerId);
      return {
        ...player,
        connected: live?.connected ?? false,
        activeEmote: live?.activeEmote,
      };
    });
  }

  return resultRoom?.players ?? [];
}
