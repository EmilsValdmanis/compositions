import { DISCARD_DROP_ID } from "#/components/game/board-drop-targets";
import { use, type ReactNode } from "react";
import { BoardDrag } from "./board-dnd";

export function DiscardDropZone({
  disabled,
  children,
}: {
  disabled: boolean;
  children: ReactNode;
}) {
  const id = disabled ? undefined : DISCARD_DROP_ID;
  const isOver = use(BoardDrag)?.over === DISCARD_DROP_ID;
  return (
    <div
      data-drop-id={id}
      className="discard-target"
      data-over={(isOver && !disabled) || undefined}
    >
      {children}
    </div>
  );
}
