import { PLAYER_EMOTES } from "@compositions/protocol";
import SmileIcon from "@hugeicons/core-free-icons/SmileIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Popover, PopoverContent, PopoverTrigger } from "#/components/ui/popover";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";

const reactionDuration = 4_000;

export function PlayerEmoteBubble({
  emote,
  playerName,
}: {
  emote: { id: string; emoji: string; expiresAt: string };
  playerName: string;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [finished, setFinished] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || finished) return;

    function updatePosition() {
      const currentAnchor = anchorRef.current;
      if (!currentAnchor) return;

      const rect = currentAnchor.getBoundingClientRect();
      setPosition((current) =>
        current?.left === rect.left && current.top === rect.top
          ? current
          : { left: rect.left, top: rect.top },
      );
    }

    updatePosition();
    const timeout = setTimeout(() => setFinished(true), reactionDuration);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updatePosition);
    resizeObserver?.observe(anchor.parentElement ?? anchor);

    return () => {
      clearTimeout(timeout);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      resizeObserver?.disconnect();
    };
  }, [finished]);

  // On a quiet table the next snapshot can be minutes away. Release the
  // popup and its listeners as soon as the reaction fades.
  if (finished) return null;

  return (
    <>
      <span ref={anchorRef} className="pointer-events-none absolute -top-6 left-8 size-0" />
      {position
        ? createPortal(
            <span
              role="status"
              aria-label={m.player_emote()}
              className="seat-reaction pointer-events-none fixed top-(--y) left-(--x) z-50 grid size-9 place-items-center rounded-full bg-card shadow-tide"
              style={
                {
                  "--x": position.left + "px",
                  "--y": position.top + "px",
                  "--duration": reactionDuration + "ms",
                } as CSSProperties
              }
            >
              <span className="sr-only">{playerName} </span>
              <span className="font-emoji text-xl/none">{emote.emoji}</span>
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

export function PlayerEmotePicker({
  raised,
  onSendEmote,
  className,
}: {
  raised?: boolean;
  onSendEmote: (emoji: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  function handleSendEmote(emoji: string) {
    onSendEmote(emoji);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={raised ? "raised" : "secondary"}
            size={raised ? "icon" : "icon-sm"}
            className={className}
            aria-label={m.open_emotes()}
          />
        }
      >
        <HugeiconsIcon icon={SmileIcon} strokeWidth={2} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-auto" size="sm">
        <div className="grid grid-cols-6 max-[17rem]:grid-cols-4">
          {PLAYER_EMOTES.map((emoji) => (
            <Button
              key={emoji}
              type="button"
              variant="ghost"
              size="icon"
              className="pointer-fine:size-9"
              aria-label={m.send_emote({ emoji })}
              onClick={() => handleSendEmote(emoji)}
            >
              <span className="font-emoji text-2xl/none" aria-hidden>
                {emoji}
              </span>
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
