import { DISCARD_DROP_ID } from "./drop-targets";
import type { ReactNode } from "react";
import { useIsDropOver } from "./drag-store";

export function DiscardDropZone({
  disabled,
  children,
}: {
  disabled: boolean;
  children: ReactNode;
}) {
  const id = disabled ? undefined : DISCARD_DROP_ID;
  const isOver = useIsDropOver(id);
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
