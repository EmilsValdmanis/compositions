import { useContext, useEffect } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { appContextQueryKey } from "#/lib/app-context";
import { isSessionEnded, type LobbyState } from "./game-lobby-state";
import { useGameWebSocket } from "./game-websocket-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { Spinner } from "#/components/ui/spinner";
import { Button } from "#/components/ui/button";
import { Caption } from "#/components/typography";
import { m } from "#/paraglide/messages.js";

type ConnectionStatus = LobbyState["connectionStatus"];

export function ConnectionRecoveryDialog({
  connectionStatus,
}: {
  connectionStatus: ConnectionStatus;
}) {
  if (isSessionEnded(connectionStatus)) {
    const expired = connectionStatus === "expired";
    return (
      <Dialog dismissible={false} open>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{m.session_ended()}</DialogTitle>
            <DialogDescription>
              {expired ? m.error_auth_required() : m.error_session_not_found()}
            </DialogDescription>
          </DialogHeader>
          {/* Reload through the route guard to recheck the cookie and keep the return URL. */}
          <Button size="lg" onClick={() => window.location.reload()}>
            {expired ? m.sign_in() : m.reload_app()}
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog dismissible={false} open={connectionStatus === "disconnected"}>
      <DialogContent
        showCloseButton={false}
        className="max-w-xs justify-items-center text-center sm:max-w-sm"
      >
        <div
          className="relative grid size-16 place-items-center rounded-full bg-secondary text-brand"
          aria-hidden="true"
        >
          <img src="/tide/seat-3.svg" className="rounded-full" width="36" height="36" alt="" />
          <span className="absolute -right-0.5 bottom-0 rounded-full bg-card p-1">
            <Spinner className="size-5" />
          </span>
        </div>
        <DialogHeader className="items-center">
          <DialogTitle>{m.reconnecting_game()}</DialogTitle>
          <DialogDescription className="max-w-xs">
            {m.connection_interrupted_description()}
          </DialogDescription>
          <Caption className="max-w-xs text-balance" role="note">
            {m.connection_long_wait_hint()}
          </Caption>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}

export function GlobalConnectionRecoveryDialog() {
  const { state } = useGameWebSocket(({ connectionStatus }) => ({ connectionStatus }));
  const queryClient = useContext(QueryClientContext);

  useEffect(() => {
    if (state.connectionStatus === "expired") {
      queryClient?.removeQueries({ queryKey: appContextQueryKey });
    }
  }, [queryClient, state.connectionStatus]);

  return <ConnectionRecoveryDialog connectionStatus={state.connectionStatus} />;
}
