import { Spinner } from "#/components/ui/spinner";
import { H6, P } from "#/components/typography";
import { m } from "#/paraglide/messages.js";

export function GameRouteLoadingScreen() {
  return (
    <section className="flex flex-1 items-center justify-center">
      <div
        role="status"
        className="flex flex-col items-center gap-3 rounded-3xl bg-card p-6 text-center shadow-panel"
      >
        <Spinner className="size-8" />
        <div className="space-y-1">
          <H6>{m.reconnecting_game()}</H6>
          <P size="sm" className="text-muted-foreground">
            {m.loading_room_state()}
          </P>
        </div>
      </div>
    </section>
  );
}
