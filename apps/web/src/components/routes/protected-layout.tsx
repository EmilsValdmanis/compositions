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

  return (
    <SidebarProvider
      defaultOpen={sidebarOpen}
      className="h-full min-h-0! flex-1"
      style={{ "--sidebar-width": "18rem" } as React.CSSProperties}
    >
      <AppSidebar />
      <SidebarInset className="min-h-0 overflow-hidden">
        <AppHeader />
        <div className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto p-2 md:gap-4 [@media(max-height:600px)]:gap-2">
          {children}
        </div>
      </SidebarInset>
      {session ? <GlobalConnectionRecoveryDialog /> : null}
    </SidebarProvider>
  );
}

function AppHeader() {
  const { session } = rootRouteApi.useRouteContext();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-2 md:h-16 md:border-none">
      <SidebarTrigger />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <GameControlsMenu />
        {session ? <NotificationsDropdown /> : null}
        <ThemeSwitcher />
      </div>
    </header>
  );
}
