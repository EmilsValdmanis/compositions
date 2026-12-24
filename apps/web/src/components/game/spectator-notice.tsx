import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "#/components/ui/toast";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";

export function SpectatorNotice({
  onStopSpectating,
}: {
  onStopSpectating: () => Promise<unknown>;
}) {
  return (
    <aside className="spectator-notice" aria-label={m.watching_game()}>
      <HugeiconsIcon icon={ViewIcon} aria-hidden="true" />
      <div>
        <strong>{m.watching_game()}</strong>
        <span>{m.spectator_hand_hidden()}</span>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => void onStopSpectating().catch(() => toast.error(m.social_action_failed()))}
      >
        {m.stop_watching()}
      </Button>
    </aside>
  );
}
