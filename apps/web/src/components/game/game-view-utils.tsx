import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ChevronUpIcon from "@hugeicons/core-free-icons/ChevronUpIcon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { type PlayerSnapshot } from "@compositions/protocol";
import { playerById } from "#/components/game/game-view-helpers";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { m } from "#/paraglide/messages.js";

export function SeatPortrait({ player }: { player: PlayerSnapshot }) {
  return (
    <>
      {player.imageUrl ? <AvatarImage src={player.imageUrl} alt={player.name} /> : null}
      <AvatarFallback>
        <img
          src={`/tide/seat-${player.seat}.svg`}
          alt={player.name}
          className="size-full rounded-full"
        />
      </AvatarFallback>
    </>
  );
}

type ActivityLabelProps = {
  players: PlayerSnapshot[];
  playerId?: string;
};

function ActivityLabel({
  players,
  playerId,
  label,
  icon,
}: ActivityLabelProps & {
  label: string;
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
}) {
  const player = playerById(players, playerId);
  return (
    <p className="activity-label flex items-center gap-1 text-card-label/4 font-bold uppercase">
      <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
      {player ? (
        <Avatar className="size-5">
          <SeatPortrait player={player} />
        </Avatar>
      ) : null}
    </p>
  );
}

export function NewActivityLabel(props: ActivityLabelProps) {
  return <ActivityLabel {...props} label={m.activity_new()} icon={SparklesIcon} />;
}

export function AddActivityLabel(props: ActivityLabelProps) {
  return <ActivityLabel {...props} label={m.activity_add()} icon={Add01Icon} />;
}

export function ReclaimActivityLabel(props: ActivityLabelProps) {
  return <ActivityLabel {...props} label={m.activity_reclaim()} icon={ChevronUpIcon} />;
}
