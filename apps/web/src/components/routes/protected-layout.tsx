import { useState } from "react";
import { HeaderTarget } from "#/components/header-tools";
import { Outlet, getRouteApi } from "@tanstack/react-router";
import { GameWebSocketProvider } from "#/components/game-websocket-provider";
import { AutoConnectWebSocket } from "#/components/routes/auto-connect-websocket";
import { AppSidebar } from "#/components/app-sidebar";
import { GlobalConnectionRecoveryDialog } from "#/components/connection-recovery-dialog";
import { GameControlsMenu } from "#/components/game/game-controls-menu";
import { GameOnboardingProvider } from "#/components/game/game-onboarding-provider";
import { NotificationsDropdown } from "#/components/social/notifications-dropdown";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar";

const rootRouteApi = getRouteApi("__root__");

export function ProtectedLayout({ children = <Outlet /> }: { children?: React.ReactNode }) {
  const { session } = rootRouteApi.useRouteContext();
  const playerID = session?.user.id ?? "unauthenticated";

  return (
    <GameWebSocketProvider key={playerID}>
      <GameOnboardingProvider
        isGuest={session?.user.isGuest}
        completedVersion={session?.user.onboardingVersion ?? null}
        requiredVersion={session?.user.requiredOnboardingVersion ?? null}
      >
        <AppShell>{children}</AppShell>
      </GameOnboardingProvider>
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
      <SidebarInset className="min-h-0 overflow-clip">
        <AppHeader toolsRef={setTools} />
        <div className="app-content">
          <HeaderTarget value={tools}>{children}</HeaderTarget>
        </div>
      </SidebarInset>
      {session ? <GlobalConnectionRecoveryDialog /> : null}
    </SidebarProvider>
  );
}

function AppHeader({ toolsRef }: { toolsRef: (node: HTMLDivElement | null) => void }) {
  const { session } = rootRouteApi.useRouteContext();

  return (
    <header className="app-header">
      <SidebarTrigger />
      <div ref={toolsRef} className="top-tools" />
      <div className="app-tools">
        <GameControlsMenu />
        {session && !session.user.isGuest ? <NotificationsDropdown /> : null}
        <ThemeSwitcher />
      </div>
    </header>
  );
}
