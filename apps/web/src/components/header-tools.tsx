import { createContext, use, type ReactNode } from "react";
import { createPortal } from "react-dom";

// No provider means standalone play. A null target means the app header
// is still mounting, so the controls must not take up space in the board.
export const HeaderTarget = createContext<HTMLDivElement | null | undefined>(undefined);

export function HeaderTools({ children }: { children: ReactNode }) {
  const target = use(HeaderTarget);
  if (target === undefined) return children;
  return target ? createPortal(children, target) : null;
}
