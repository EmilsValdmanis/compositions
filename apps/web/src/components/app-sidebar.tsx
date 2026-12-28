import CodeXmlIcon from "@hugeicons/core-free-icons/CodeXmlIcon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import ShieldUserIcon from "@hugeicons/core-free-icons/ShieldUserIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { MAX_PLAYERS } from "@compositions/protocol";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useGameWebSocket } from "#/realtime/game-websocket-provider";
import { SidebarFriendsList } from "#/components/social/friends-list";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "#/components/ui/sidebar";
import { UserDropdown } from "#/components/user-dropdown";
import { m } from "#/paraglide/messages.js";

const rootRouteApi = getRouteApi("__root__");

export function AppSidebar() {
  const { session } = rootRouteApi.useRouteContext();
  const { state, dismissCompletedGame, removeFriend, sendGameInvite, spectateGame } =
    useGameWebSocket(({ room, social, isSpectating, connectionStatus }) => ({
      room,
      social,
      isSpectating,
      connectionStatus,
    }));
  const { setOpenMobile } = useSidebar();
  const players = state.room?.players ?? [];
  const canInvite = Boolean(
    state.room &&
    state.room.phase === "lobby" &&
    !state.room.pendingDealChoice &&
    players.length < MAX_PLAYERS,
  );
  const unavailableUserIds = players.flatMap((player) => (player.userId ? [player.userId] : []));

  function closeMobileSidebar() {
    setOpenMobile(false);
  }

  function goToLobby() {
    dismissCompletedGame();
    closeMobileSidebar();
  }

  return (
    <Sidebar side="left" variant="floating" collapsible="icon" className="absolute h-full">
      <SidebarHeader>
        <div className="sidebar-mark flex items-center gap-2 overflow-hidden px-1 pt-1.5 pb-3 text-xl/normal font-extrabold tracking-mark text-brand group-data-[collapsible=icon]:p-0 [@media(height<=30rem)]:max-h-14.5 [@media(height<=30rem)]:group-data-[collapsible=icon]:max-h-0">
          <img
            className="size-10 flex-none rounded-circle bg-paper object-contain p-1"
            src="/tide/joker.svg"
            alt=""
            width="40"
            height="40"
          />
          <span className="whitespace-nowrap [text-box:trim-both_cap_alphabetic] group-data-[collapsible=icon]:opacity-0">
            {m.app_name()}
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent className="overflow-hidden">
        <SidebarGroup className="shrink-0">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip={m.lobby()}
                  render={
                    <Link
                      to="/"
                      activeOptions={{ exact: true }}
                      activeProps={{ "data-active": true }}
                      onClick={goToLobby}
                    />
                  }
                >
                  <HugeiconsIcon icon={Home01Icon} />
                  <span>{m.lobby()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip={m.leaderboard()}
                  render={
                    <Link
                      to="/leaderboard"
                      activeOptions={{ exact: true }}
                      activeProps={{ "data-active": true }}
                      onClick={closeMobileSidebar}
                    />
                  }
                >
                  <HugeiconsIcon icon={RankingIcon} />
                  <span>{m.leaderboard()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {session?.user.isAdmin ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={m.admin()}
                    render={
                      <Link
                        to="/admin"
                        activeOptions={{ exact: true }}
                        activeProps={{ "data-active": true }}
                        onClick={closeMobileSidebar}
                      />
                    }
                  >
                    <HugeiconsIcon icon={ShieldUserIcon} />
                    <span>{m.admin()}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              {import.meta.env.DEV ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={m.dev_ui()}
                    render={
                      <Link
                        to="/dev-ui"
                        activeOptions={{ exact: true }}
                        activeProps={{ "data-active": true }}
                        onClick={closeMobileSidebar}
                      />
                    }
                  >
                    <HugeiconsIcon icon={CodeXmlIcon} />
                    <span>{m.dev_ui()}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {session && !session.user.isGuest ? (
          <SidebarFriendsList
            friends={state.social.friends}
            isLoading={state.connectionStatus !== "connected" || state.social.userId === ""}
            canInvite={canInvite}
            canSpectate={!state.room || state.isSpectating}
            unavailableUserIds={unavailableUserIds}
            onInvite={sendGameInvite}
            onSpectate={spectateGame}
            onUnfriend={removeFriend}
          />
        ) : null}
      </SidebarContent>

      {session ? (
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserDropdown presentation="sidebar" />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}
