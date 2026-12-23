import { createContext, use, useEffect, useState } from "react";
import { useSelector } from "@tanstack/react-store";
import { shallow } from "@tanstack/store";
import type { LobbyState } from "#/lib/game-lobby-state";
import { createGameConnection } from "#/lib/game-connection";

const GameWebSocketContext = createContext<ReturnType<typeof createGameConnection> | null>(null);

export function GameWebSocketProvider({ children }: { children: React.ReactNode }) {
  const [connection] = useState(createGameConnection);

  useEffect(() => {
    window.addEventListener("beforeunload", connection.stop);
    window.addEventListener("pagehide", connection.stop);

    return () => {
      window.removeEventListener("beforeunload", connection.stop);
      window.removeEventListener("pagehide", connection.stop);
      connection.stop();
    };
  }, [connection]);

  return <GameWebSocketContext value={connection}>{children}</GameWebSocketContext>;
}

function useConnection() {
  const connection = use(GameWebSocketContext);
  if (!connection) {
    throw new Error("useGameWebSocket must be used within a GameWebSocketProvider");
  }

  return connection;
}

export function useGameCommands() {
  return useConnection().commands;
}

export function useGameWebSocket<T = LobbyState>(select?: (state: LobbyState) => T) {
  const connection = useConnection();
  const state = useSelector(connection.store, select, { compare: shallow });
  return { ...connection.commands, state };
}
