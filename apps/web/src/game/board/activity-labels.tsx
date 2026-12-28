import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import type { PlayerSnapshot } from "@compositions/protocol";
import ChevronUpIcon from "@hugeicons/core-free-icons/ChevronUpIcon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Avatar } from "#/components/ui/avatar";
import { m } from "#/paraglide/messages.js";
import { SeatPortrait } from "#/game/players/seat-portrait";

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
    <p
      data-composition-label="activity"
      className="flex h-6 w-fit items-center gap-1 rounded-chip bg-card px-tag text-card-label/4 font-bold tracking-tag whitespace-nowrap text-brand uppercase text-shadow-none in-data-[composition-label=draft]:bg-transparent in-data-[composition-label=draft]:px-1"
    >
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

function playerById(players: PlayerSnapshot[], playerId?: string) {
  return players.find((player) => player.playerId === playerId) ?? null;
}
