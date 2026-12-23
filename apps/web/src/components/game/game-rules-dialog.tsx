import { GameRulesGuide } from "#/components/game/game-rules-guide";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { ScrollArea } from "#/components/ui/scroll-area";
import { m } from "#/paraglide/messages.js";

type GameRulesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function GameRulesDialog({ open, onOpenChange }: GameRulesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[min(58rem,calc(100vw-2rem))] max-w-none grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-none">
        <DialogHeader>
          <DialogTitle>{m.rules()}</DialogTitle>
          <DialogDescription>{m.rules_description()}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="min-h-0 max-h-[min(72dvh,48rem)] min-w-0">
          <GameRulesGuide />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
