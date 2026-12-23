import { useDraggable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import type { ComponentProps, CSSProperties } from "react";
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
  const drag = useSortable({ id, data: { card } });
  const face = gameCardProps({ card, size, className, faceDown, decoration, invalid });
  return <CardButton {...face} drag={drag} transition={drag.transition} />;
}

export function DrawCard({
  source,
  disabled,
  card,
  faceDown,
}: Pick<GameCardProps, "card" | "faceDown"> & { source: "deck" | "discard"; disabled: boolean }) {
  const drag = useDraggable({
    id: source === "deck" ? "draw-pile" : "discard-draw",
    disabled,
    data: { drawSource: source },
  });
  return <CardButton {...gameCardProps({ card, faceDown })} drag={drag} disabled={disabled} />;
}

function CardButton({
  drag: { setNodeRef, attributes, listeners, transform, isDragging },
  transition,
  className,
  disabled,
  ...props
}: ComponentProps<"button"> & {
  drag: Pick<
    ReturnType<typeof useDraggable>,
    "setNodeRef" | "attributes" | "listeners" | "transform" | "isDragging"
  >;
  transition?: string;
}) {
  return (
    <button
      {...props}
      {...attributes}
      {...listeners}
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      style={
        {
          "--drag-transform": transform
            ? `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scaleX}, ${transform.scaleY})`
            : undefined,
          "--drag-transition": transition,
        } as CSSProperties
      }
      className={cn(
        className,
        transform && "transform-(--drag-transform)",
        transition && "drag-transition",
        isDragging && "z-20 opacity-0",
        disabled
          ? "cursor-default"
          : "cursor-grab touch-pan-x active:scale-98 active:cursor-grabbing xl:touch-none",
      )}
    />
  );
}
