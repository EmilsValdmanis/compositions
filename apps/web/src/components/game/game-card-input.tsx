import { use, type ComponentProps } from "react";
import { m } from "#/paraglide/messages.js";
import { BoardSelection } from "./use-board-selection";
import { BoardDragHelp, useIsDragged } from "./board-dnd";
import { cn } from "#/lib/utils";
import { gameCardProps, type GameCardProps } from "./game-card";

export function SortableCard({
  id,
  card,
  size,
  className,
  faceDown,
  decoration,
  invalid,
}: GameCardProps & { id: string }) {
  const selection = use(BoardSelection);
  const required = size === "hand" && selection?.requiredKey === id;
  const face = gameCardProps({ card, size, className, faceDown, decoration, invalid });
  return (
    <CardButton
      {...face}
      dragId={id}
      data-drop-id={id}
      data-required={required || undefined}
      aria-description={required ? m.error_use_drawn_discard() : undefined}
      onClick={() => selection?.toggle(id)}
      aria-pressed={
        size === "hand" && selection?.canSelect ? selection.keys.includes(id) : undefined
      }
    />
  );
}

export function DrawCard({
  buttonId,
  source,
  disabled,
  card,
  faceDown,
}: Pick<GameCardProps, "card" | "faceDown"> & {
  buttonId?: string;
  source: "deck" | "discard";
  disabled: boolean;
}) {
  const selection = use(BoardSelection);

  return (
    <CardButton
      {...gameCardProps({ card, faceDown, size: "pile" })}
      dragId={source === "deck" ? "draw-pile" : "discard-draw"}
      data-draw-source={source}
      id={buttonId}
      aria-labelledby={buttonId && !disabled ? `${buttonId}-action ${buttonId}` : undefined}
      disabled={disabled}
      onClick={() => selection?.draw(source)}
    />
  );
}

function CardButton({
  dragId,
  className,
  disabled,
  ...props
}: ComponentProps<"button"> & { dragId: string }) {
  const isDragged = useIsDragged(dragId);
  return (
    <button
      {...props}
      type="button"
      disabled={disabled}
      data-drag-id={dragId}
      aria-describedby={use(BoardDragHelp)}
      onContextMenu={(event) => {
        if (!disabled) event.preventDefault();
      }}
      className={cn(
        className,
        isDragged && "opacity-0",
        disabled
          ? "cursor-default"
          : "cursor-grab touch-pan-x active:scale-98 active:cursor-grabbing xl:touch-none",
      )}
    />
  );
}
