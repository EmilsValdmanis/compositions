import { useEffect } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useGameCommands } from "#/components/game-websocket-provider";

const rootRouteApi = getRouteApi("__root__");

export function AutoConnectWebSocket() {
  const { connect, disconnect } = useGameCommands();
  const { session } = rootRouteApi.useRouteContext();
  const isAuthenticated = !!session;
  useEffect(() => {
    if (!isAuthenticated) {
      disconnect();
      return;
    }

    // Let an immediate unmount or Strict Mode replay cancel the handshake.
    let active = true;
    queueMicrotask(() => {
      if (active) connect();
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, connect, disconnect]);

  return null;
}
