import { ShellContent, ShellHeader } from "./shell";
import { useState } from "react";
import { HeaderTarget } from "#/components/header-tools";
import { Outlet, getRouteApi } from "@tanstack/react-router";
import { GameWebSocketProvider } from "#/realtime/game-websocket-provider";
import { AutoConnectWebSocket } from "#/realtime/auto-connect-websocket";
import { AppSidebar } from "#/components/app-sidebar";
import { GlobalConnectionRecoveryDialog } from "#/realtime/connection-recovery-dialog";
import { GameControlsMenu } from "#/game/game-controls-menu";
import { NotificationsDropdown } from "#/components/social/notifications-dropdown";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar";

const rootRouteApi = getRouteApi("__root__");

export function ProtectedLayout({ children = <Outlet /> }: { children?: React.ReactNode }) {
  const { session } = rootRouteApi.useRouteContext();
  const playerID = session?.user.id ?? "unauthenticated";

  return (
    <GameWebSocketProvider key={playerID}>
      <AppShell>{children}</AppShell>
      <AutoConnectWebSocket />
    </GameWebSocketProvider>
  );
}

function AppShell({ children }: { children: React.ReactNode }) {
  const { session, sidebarOpen } = rootRouteApi.useRouteContext();
  const [tools, setTools] = useState<HTMLDivElement | null>(null);

  return (
    <SidebarProvider
      defaultOpen={sidebarOpen}
      className="relative h-full min-h-0! flex-1"
      style={
        {
          "--sidebar-width": "18rem",
          "--sidebar-width-icon": "var(--tool-size)",
          "--sidebar-padding": "var(--shell-inset)",
        } as React.CSSProperties
      }
    >
      <AppSidebar />
      <SidebarInset className="min-h-0 min-w-0">
        <AppHeader toolsRef={setTools} />
        <ShellContent>
          <HeaderTarget value={tools}>{children}</HeaderTarget>
        </ShellContent>
      </SidebarInset>
      {session ? <GlobalConnectionRecoveryDialog /> : null}
    </SidebarProvider>
  );
}

function AppHeader({ toolsRef }: { toolsRef: (node: HTMLDivElement | null) => void }) {
  const { session } = rootRouteApi.useRouteContext();

  return (
    <ShellHeader>
      <SidebarTrigger />
      <div ref={toolsRef} className="@container/toolbar flex min-w-0 flex-1" />
      <div className="flex items-center gap-(--tool-gap)">
        <GameControlsMenu />
        {session && !session.user.isGuest ? <NotificationsDropdown /> : null}
        <ThemeSwitcher />
      </div>
    </ShellHeader>
  );
}
