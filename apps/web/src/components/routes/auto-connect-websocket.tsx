import { useEffect } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useGameWebSocket } from "#/components/game-websocket-provider";

const rootRouteApi = getRouteApi("__root__");

export function AutoConnectWebSocket() {
  const {
    connect,
    disconnect,
    stop,
    state: ended,
  } = useGameWebSocket(
    ({ connectionStatus }) => connectionStatus === "expired" || connectionStatus === "replaced",
  );
  const { session } = rootRouteApi.useRouteContext();
  const isAuthenticated = !!session;
  useEffect(() => {
    if (!isAuthenticated) {
      disconnect();
      return;
    }
    if (ended) return;

    // Let an immediate unmount or Strict Mode replay cancel the handshake.
    let active = true;
    queueMicrotask(() => {
      if (active) connect();
    });

    // A mobile browser can restore the same document without remounting React.
    // Reconnect with the saved session, without replaying a pending game action.
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) connect();
    };
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", resume);
    return () => {
      active = false;
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", resume);
    };
  }, [isAuthenticated, ended, connect, disconnect, stop]);

  return null;
}
