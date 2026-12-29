import {
  emptySocialState,
  isSocialAction,
  type GameEvent,
  type GameSnapshot,
  type RoomSnapshot,
  type SocialState,
  type TurnActivitySnapshot,
} from "@compositions/protocol";
import { gameErrorMessage } from "./game-error-messages";

type ConnectionStatus =
  | "idle"
  | "disconnected"
  | "connecting"
  | "connected"
  | "expired"
  | "replaced";

export function isSessionEnded(status: ConnectionStatus) {
  return status === "expired" || status === "replaced";
}

export type CompletedGameSnapshot = {
  room: RoomSnapshot;
  game: GameSnapshot;
};

export type LobbyState = {
  connectionStatus: ConnectionStatus;
  sessionId: string;
  playerId: string;
  room: RoomSnapshot | null;
  game: GameSnapshot | null;
  lastError: string | null;
  lastErrorCode: string | null;
  lastErrorId: number;
  completedGame: CompletedGameSnapshot | null;
  isSpectating: boolean;
  social: SocialState;
};

export function initialLobbyState(): LobbyState {
  return {
    connectionStatus: "idle",
    sessionId: "",
    playerId: "",
    room: null,
    game: null,
    lastError: null,
    lastErrorCode: null,
    lastErrorId: 0,
    completedGame: null,
    isSpectating: false,
    social: emptySocialState(""),
  };
}

export function withError(
  current: LobbyState,
  code: string,
  partial?: Partial<LobbyState>,
): LobbyState {
  return {
    ...current,
    ...partial,
    lastError: gameErrorMessage(code),
    lastErrorCode: code,
    lastErrorId: current.lastErrorId + 1,
  };
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameValue(item, b[i]))
    );
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (
      !Object.hasOwn(b, key) ||
      !sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
    )
      return false;
  }
  return true;
}

function stabilizeRoom(current: RoomSnapshot | null, incoming: RoomSnapshot | null | undefined) {
  if (incoming === undefined) return current;
  if (incoming === null) return null;
  return current && sameValue(current, incoming) ? current : incoming;
}

export function clearError(current: LobbyState, partial?: Partial<LobbyState>): LobbyState {
  if (!partial && current.lastError === null && current.lastErrorCode === null) return current;
  return {
    ...current,
    ...partial,
    lastError: null,
    lastErrorCode: null,
  };
}

// These updates happen automatically while a player arranges cards.
export function isBoardSync(action: string | undefined) {
  return action === "draft_update" || action === "set_hand_order";
}

export function reduceIncomingMessage(current: LobbyState, event: GameEvent): LobbyState {
  const { type, data } = event;
  switch (type) {
    case "connected": {
      // On reconnect the server only sends a board if we still have a seat.
      // A new identity must not inherit another session's hand or results.
      const changed = current.sessionId !== data.sessionId || current.playerId !== data.playerId;
      return clearError(changed ? initialLobbyState() : current, {
        connectionStatus: "connected",
        sessionId: data.sessionId,
        playerId: data.playerId,
        ...(current.isSpectating && { room: null, game: null, completedGame: null }),
        isSpectating: false,
      });
    }
    case "room_state": {
      const room = stabilizeRoom(current.room, data?.room ?? null);
      const completedGame =
        room?.phase === "game_over" && current.game
          ? { room, game: current.game }
          : current.completedGame;

      return clearError(current, {
        room,
        game: room?.phase === "lobby" ? null : current.game,
        isSpectating: current.isSpectating && room?.phase !== "lobby",
        completedGame: room?.pendingDealChoice ? null : completedGame,
      });
    }
    case "game_state": {
      const room = stabilizeRoom(current.room, data?.room);
      return clearError(current, {
        room,
        game: data?.game ?? null,
        isSpectating: data?.spectating === true,
        completedGame:
          room?.phase === "game_over" && data?.game
            ? { room, game: data.game }
            : room?.phase === "in_progress" || room?.phase === "round_over"
              ? null
              : current.completedGame,
      });
    }
    case "draft_update": {
      const game = current.game;
      if (
        !game ||
        game.round !== data.round ||
        game.turn.number !== data.turnNumber ||
        game.turn.playerId !== data.playerId ||
        data.playerId === current.playerId
      )
        return current;
      const previous = game.turnActivity;
      const sameTurn =
        previous &&
        previous.playerId === data.playerId &&
        previous.round === data.round &&
        previous.turnNumber === data.turnNumber;
      const turnActivity: TurnActivitySnapshot = sameTurn
        ? { ...previous, draftCompositions: data.draftCompositions }
        : {
            playerId: data.playerId,
            round: data.round,
            turnNumber: data.turnNumber,
            baselineCompositions: game.activeCompositions,
            draftCompositions: data.draftCompositions,
          };
      return clearError(current, {
        game: { ...game, turnActivity },
      });
    }
    case "spectating_ended":
      if (!current.isSpectating) return current;
      return clearError(current, {
        room: null,
        game: null,
        isSpectating: false,
      });
    case "action_result":
      return clearError(current);
    case "left_room":
      return clearError(current, {
        room: null,
        game: null,
        completedGame: null,
        isSpectating: false,
      });
    case "social_state":
      return clearError(current, {
        social: { ...emptySocialState(current.social.userId), ...data },
      });
    case "error": {
      const code = data?.code ?? "internal_error";
      if (isBoardSync(data?.action)) return current;
      if (isSocialAction(data?.action)) {
        return clearError(current);
      }

      return withError(current, code, {
        connectionStatus:
          current.connectionStatus === "connecting" ? "disconnected" : current.connectionStatus,
      });
    }
    default:
      return withError(current, "unknown_message_type");
  }
}
