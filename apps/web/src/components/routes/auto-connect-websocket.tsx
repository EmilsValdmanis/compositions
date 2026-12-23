import { useEffect, useEffectEvent } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useGameCommands } from "#/components/game-websocket-provider";

const rootRouteApi = getRouteApi("__root__");

export function AutoConnectWebSocket() {
  const { connect, disconnect } = useGameCommands();
  const { session } = rootRouteApi.useRouteContext();
  const isAuthenticated = !!session;
  const syncConnection = useEffectEvent(() => {
    if (isAuthenticated) {
      connect();
      return;
    }

    disconnect();
  });

  useEffect(() => {
    syncConnection();
  }, [isAuthenticated]);

  return null;
}
