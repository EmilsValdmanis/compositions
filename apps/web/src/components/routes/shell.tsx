import type { ReactNode } from "react";

export function ShellHeader({ children }: { children: ReactNode }) {
  return (
    <header
      data-slot="app-header"
      className="flex flex-none items-center justify-between gap-(--tool-gap) px-(--shell-inset) pt-(--shell-inset) pb-1 md:in-data-[slot=sidebar-inset]:pl-0 [@media(height<=30rem)]:pb-0"
    >
      {children}
    </header>
  );
}

export function ShellContent({
  as: Element = "div",
  children,
}: {
  as?: "div" | "main";
  children: ReactNode;
}) {
  return (
    <Element className="flex min-h-0 w-full flex-1 flex-col overflow-auto overscroll-none px-gutter py-page has-[.board-frame]:overflow-clip [@media(height<=30rem)]:pt-0.5 [@media(height<=30rem)]:pb-1.5">
      {children}
    </Element>
  );
}
