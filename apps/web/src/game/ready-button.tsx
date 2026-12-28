import { useId, useTransition } from "react";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import ReplayIcon from "@hugeicons/core-free-icons/ReplayIcon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { RematchSnapshot, RoomSnapshot } from "@compositions/protocol";
import { Button } from "#/components/ui/button";
import { Spinner } from "#/components/ui/spinner";
import { toast } from "#/components/ui/toast";
import { m } from "#/paraglide/messages.js";

type Props = {
  offer: RematchSnapshot | NonNullable<RoomSnapshot["nextRound"]>;
  playerId: string;
  total: number;
  connected: boolean;
  onReady: (gameId: string, ready: boolean) => Promise<unknown>;
};

export function ReadyButton({ offer, playerId, total, connected, onReady }: Props) {
  const [pending, startTransition] = useTransition();
  const id = useId();
  const nextRound = "round" in offer;
  const ready = offer.readyPlayerIds.includes(playerId);
  const count = offer.readyPlayerIds.length;
  function vote() {
    startTransition(async () => {
      try {
        await onReady(offer.gameId, !ready);
      } catch (error) {
        // Server errors already reach the global toast. A lost reply has no frame.
        if (error instanceof Error && error.message === "command_timeout")
          toast.error(m.error_command_timeout());
      }
    });
  }
  return (
    <div className="ready-action grid min-w-0 grid-cols-1 gap-ready text-center text-balance in-data-results:max-w-xs in-data-results:flex-1 in-data-results:only:mx-auto @max-lg/score-sheet:max-w-none @max-lg/score-sheet:basis-full max-tablet:compact-lobby:in-data-lobby:gap-2">
      <Button
        size="ready"
        className="max-tablet:compact-lobby:in-data-lobby:h-11"
        variant={ready ? "secondary" : "default"}
        disabled={pending || !connected}
        onClick={vote}
        aria-pressed={ready}
        aria-describedby={id}
      >
        {pending ? (
          <Spinner />
        ) : (
          <HugeiconsIcon
            icon={ready ? Cancel01Icon : nextRound ? CheckmarkCircle02Icon : ReplayIcon}
          />
        )}
        {nextRound
          ? ready
            ? m.cancel_ready()
            : m.ready_next_round()
          : ready
            ? m.cancel_rematch()
            : m.rematch()}
        <span className="tabular-nums" aria-hidden="true">
          {count}/{total}
        </span>
      </Button>
      <span
        id={id}
        role="status"
        className="text-xs font-medium text-muted-foreground compact-height:in-data-results:sr-only"
      >
        <span className="sr-only">{m.rematch_ready({ ready: count, total })}. </span>
        {nextRound
          ? m.next_round_hint()
          : offer.gameMode === "quick"
            ? m.rematch_quick()
            : m.rematch_full()}
      </span>
    </div>
  );
}
