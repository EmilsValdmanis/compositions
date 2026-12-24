import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ChevronUpIcon from "@hugeicons/core-free-icons/ChevronUpIcon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { type PlayerSnapshot } from "@compositions/protocol";
import { playerById } from "#/components/game/game-view-helpers";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Caption } from "#/components/typography";
import { cn, getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

function PlayerMarker({
  players,
  playerId,
  className,
}: {
  players: PlayerSnapshot[];
  playerId?: string;
  className?: string;
}) {
  const player = playerById(players, playerId);

  if (!player) {
    return null;
  }

  return (
    <Avatar size="sm" className={className}>
      {player.imageUrl ? <AvatarImage src={player.imageUrl} alt={player.name} /> : null}
      <AvatarFallback>{getUserInitials(player.name)}</AvatarFallback>
    </Avatar>
  );
}

function ActivityLabel({
  players,
  playerId,
  label = m.activity_new(),
  icon,
  className,
  offsetClassName,
}: {
  players: PlayerSnapshot[];
  playerId?: string;
  label?: string;
  icon?: React.ComponentProps<typeof HugeiconsIcon>["icon"];
  className?: string;
  offsetClassName?: string;
}) {
  return (
    <Caption
      className={cn(
        "activity-label flex h-5 items-center gap-1 text-card-label/4 font-bold tracking-wide uppercase",
        offsetClassName,
        className,
      )}
    >
      {icon ? (
        <HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={2} aria-hidden="true" />
      ) : null}
      <span>{label}</span>
      {playerId ? (
        <PlayerMarker players={players} playerId={playerId} className="size-4 shrink-0" />
      ) : null}
    </Caption>
  );
}

export function NewActivityLabel(
  props: Omit<Parameters<typeof ActivityLabel>[0], "label" | "icon">,
) {
  return <ActivityLabel {...props} label={m.activity_new()} icon={SparklesIcon} />;
}

export function AddActivityLabel(
  props: Omit<Parameters<typeof ActivityLabel>[0], "label" | "icon">,
) {
  return <ActivityLabel {...props} label={m.activity_add()} icon={Add01Icon} />;
}

export function ReclaimActivityLabel(
  props: Omit<Parameters<typeof ActivityLabel>[0], "label" | "icon">,
) {
  return <ActivityLabel {...props} label={m.activity_reclaim()} icon={ChevronUpIcon} />;
}
