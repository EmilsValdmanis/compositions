import type { PlayerSnapshot } from "@compositions/protocol";
import { AvatarFallback, AvatarImage } from "#/components/ui/avatar";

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
