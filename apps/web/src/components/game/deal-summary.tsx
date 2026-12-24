import type { ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { PlayerEmotePicker } from "#/components/game/player-emotes";
import { HeaderTools } from "#/components/header-tools";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "#/components/ui/dialog";

// Keep the full lobby or score sheet accessible without pushing a phone's
// cut and deal controls below the fold.
export function DealSummary({
  title,
  icon,
  description,
  children,
  onSendEmote,
}: {
  title: string;
  icon: ReactNode;
  description: ReactNode;
  children: ReactNode;
  onSendEmote: (emoji: string) => void;
}) {
  return (
    <HeaderTools>
      <div className="flex w-full items-center justify-between gap-(--tool-gap)">
        <Dialog>
          <DialogTrigger render={<Button type="button" variant="raised" size="sm" />}>
            {icon}
            {title}
          </DialogTrigger>
          <DialogContent className="max-h-[calc(100dvh-2rem)] min-w-0 overflow-y-auto overscroll-contain">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {children}
          </DialogContent>
        </Dialog>
        <PlayerEmotePicker raised onSendEmote={onSendEmote} />
      </div>
    </HeaderTools>
  );
}
