import { use, type ComponentProps } from "react";
import { m } from "#/paraglide/messages.js";
import { BoardSelection } from "#/game/board/selection-context";
import { DRAW_DRAG_IDS } from "./drop-targets";
import { BoardDragHelp, useIsDragged } from "./drag-store";
import { cn } from "#/lib/utils";
import { gameCardProps, type GameCardProps } from "#/game/cards/game-card";

export function SortableCard({
  id,
  card,
  size,
  className,
  faceDown,
  decoration,
  invalid,
  dropTarget = true,
}: GameCardProps & { id: string; dropTarget?: boolean }) {
  const selection = use(BoardSelection);
  const required = size === "hand" && selection?.requiredKey === id;
  const face = gameCardProps({ card, size, className, faceDown, decoration, invalid });
  return (
    <CardButton
      {...face}
      dragId={id}
      data-drop-id={dropTarget ? id : undefined}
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
      dragId={DRAW_DRAG_IDS[source]}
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
