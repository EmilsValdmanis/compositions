import { type LobbyState } from "#/lib/game-lobby-state";
import { useGameWebSocket } from "#/components/game-websocket-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { Spinner } from "#/components/ui/spinner";
import { Caption } from "#/components/typography";
import { m } from "#/paraglide/messages.js";

type ConnectionStatus = LobbyState["connectionStatus"];

export function ConnectionRecoveryDialog({
  connectionStatus,
}: {
  connectionStatus: ConnectionStatus;
}) {
  return (
    <Dialog dismissible={false} open={connectionStatus === "disconnected"}>
      <DialogContent
        showCloseButton={false}
        className="max-w-xs justify-items-center text-center sm:max-w-sm"
      >
        <div className="relative flex size-14 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-primary/10 ring-1 ring-primary/20" />
          <span className="flex size-11 items-center justify-center rounded-full bg-primary/10">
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

  return <ConnectionRecoveryDialog connectionStatus={state.connectionStatus} />;
}
