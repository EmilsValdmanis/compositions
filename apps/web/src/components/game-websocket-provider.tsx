import { use, useEffect, useState } from "react";
import { useSelector } from "@tanstack/react-store";
import { createStore, shallow } from "@tanstack/store";
import { initialLobbyState, type LobbyState } from "#/lib/game-lobby-state";
import { createGameConnection } from "#/lib/game-connection";
import { GameWebSocketContext } from "#/components/game-contexts";

const emptyLobbyStore = createStore(initialLobbyState());

export function GameWebSocketProvider({ children }: { children: React.ReactNode }) {
  const [connection] = useState(createGameConnection);
  const { stop } = connection.commands;

  useEffect(() => stop, [stop]);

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

export function useOptionalGameSelector<T>(select: (state: LobbyState) => T): T {
  const connection = use(GameWebSocketContext);
  return useSelector(connection?.store ?? emptyLobbyStore, select, { compare: shallow });
}

export function useOptionalGameConnected() {
  const connection = use(GameWebSocketContext);
  const connected = useSelector(
    connection?.store ?? emptyLobbyStore,
    ({ connectionStatus }) => connectionStatus === "connected",
  );
  return connection ? connected : true;
}

export function useGameWebSocket<T = LobbyState>(select?: (state: LobbyState) => T) {
  const connection = useConnection();
  const state = useSelector(connection.store, select, { compare: shallow });
  return { ...connection.commands, state };
}
