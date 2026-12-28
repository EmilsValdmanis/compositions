import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

export function LobbyLayout({
  compact,
  round,
  children,
}: {
  compact?: boolean;
  round?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "m-auto grid w-full gap-5 px-2 py-4 max-tablet:gap-4 max-tablet:px-1 max-tablet:pt-1.5 max-tablet:pb-3",
        "compact-lobby:gap-3 compact-lobby:px-1 compact-lobby:pt-1 compact-lobby:pb-2.5 compact-rematch:gap-3.5",
        "max-tablet:**:data-[slot=card]:[--card-spacing:1rem] compact-lobby:**:data-[slot=card]:[--card-spacing:0.75rem] compact-rematch:**:data-[slot=card]:[--card-spacing:0.75rem]",
        round
          ? "max-w-[68rem] items-center **:data-[slot=result-screen]:p-0"
          : "max-w-[54rem] items-start",
        compact
          ? "max-w-lg grid-cols-1"
          : "grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] max-tablet:max-w-lg max-tablet:grid-cols-1 short-landscape:max-w-[52rem] short-landscape:grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]",
      )}
    >
      {children}
    </div>
  );
}
