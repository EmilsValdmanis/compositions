import { lazy, Suspense } from "react";
import { Spinner } from "#/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { ScrollArea } from "#/components/ui/scroll-area";
import { m } from "#/paraglide/messages.js";

const GameRulesGuide = lazy(async () => ({
  default: (await import("./game-rules-guide")).GameRulesGuide,
}));

type GameRulesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function GameRulesDialog({ open, onOpenChange }: GameRulesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-rules-dialog
        className="max-h-[calc(100dvh-2rem)] w-[min(58rem,calc(100vw-2rem))] max-w-none grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-none"
      >
        <DialogHeader>
          <DialogTitle>{m.rules()}</DialogTitle>
          <DialogDescription>{m.rules_description()}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="min-h-0 max-h-[min(72dvh,48rem)] min-w-0">
          <Suspense fallback={<Spinner className="mx-auto my-6" />}>
            <GameRulesGuide />
          </Suspense>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
