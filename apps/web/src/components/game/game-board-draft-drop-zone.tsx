import { use, type ReactNode } from "react";
import { BoardDrag } from "./board-dnd";

export function GameBoardDraftDropZone({
  id,
  className,
  children,
  invalid,
  completedComposition,
}: {
  id: string;
  className?: string;
  children: ReactNode;
  invalid?: boolean;
  completedComposition?: boolean;
}) {
  const isOver = use(BoardDrag)?.over === id;

  return (
    <div
      data-drop-id={id}
      data-over={isOver ? "true" : "false"}
      data-completed-composition={completedComposition || undefined}
      aria-invalid={invalid || undefined}
      className={className}
    >
      {children}
    </div>
  );
}
