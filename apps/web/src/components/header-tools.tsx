import { createContext, use, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const HeaderTarget = createContext<HTMLDivElement | null>(null);

// The board also runs standalone in practice mode, without the app header.
export function HeaderTools({ children }: { children: ReactNode }) {
  const target = use(HeaderTarget);
  return target ? createPortal(children, target) : children;
}
