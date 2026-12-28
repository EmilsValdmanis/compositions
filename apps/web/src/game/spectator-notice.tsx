import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "#/components/ui/toast";
import { noticeStyles } from "#/components/ui/alert";
import { cn } from "#/lib/utils";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";

export function SpectatorNotice({
  onStopSpectating,
}: {
  onStopSpectating: () => Promise<unknown>;
}) {
  return (
    <aside
      className={cn(
        noticeStyles,
        "flex items-center gap-3 text-sm/normal max-tablet:text-compact/body",
      )}
      aria-label={m.watching_game()}
    >
      <HugeiconsIcon icon={ViewIcon} className="flex-none max-tablet:hidden" aria-hidden="true" />
      <div>
        <strong className="block font-extrabold short:mr-[1ch] short:inline">
          {m.watching_game()}
        </strong>
        <span className="text-muted-foreground">{m.spectator_hand_hidden()}</span>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="multiline"
        className="ml-auto max-tablet:max-w-[42%]"
        onClick={() => void onStopSpectating().catch(() => toast.error(m.social_action_failed()))}
      >
        {m.stop_watching()}
      </Button>
    </aside>
  );
}
