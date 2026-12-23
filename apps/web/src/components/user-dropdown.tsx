import { useState } from "react";
import {
  BookOpen01Icon,
  Logout02FreeIcons,
  Motion01Icon,
  PlayCircleIcon,
  UserIcon,
  VolumeHighIcon,
  VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, getRouteApi, useRouter } from "@tanstack/react-router";
import { usePreference } from "@ui-sdk/react/preferences";
import { toast } from "#/components/ui/toast";
import { GameRulesDialog } from "#/components/game/game-rules-dialog";
import { useGameOnboarding } from "#/components/game/game-onboarding-provider";
import { useGameCommands } from "#/components/game-websocket-provider";
import { LanguageSubmenu } from "#/components/language-switcher";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { SidebarMenuButton, useSidebar } from "#/components/ui/sidebar";
import { Caption, P } from "#/components/typography";
import { authClient } from "#/lib/auth-client";
import { setGameSoundsEnabled } from "#/lib/game-sounds";
import { gameSounds, reducedMotion } from "#/lib/preferences";
import { getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const rootRouteApi = getRouteApi("__root__");

export function UserDropdown({ presentation = "button" }: { presentation?: "button" | "sidebar" }) {
  const { session } = rootRouteApi.useRouteContext();
  const { isMobile, setOpenMobile } = useSidebar();
  const router = useRouter();
  const { startTutorial } = useGameOnboarding();
  const { connect, stop } = useGameCommands();
  const [rulesOpen, setRulesOpen] = useState(false);
  const soundsEnabled = usePreference(gameSounds).value === "true";
  const reduceMotion = usePreference(reducedMotion).value === "true";

  const user = session?.user;
  const displayName = user?.name || "";
  const initials = getUserInitials(displayName);

  const handleSignOut = async () => {
    // Logout revokes live sockets before the HTTP response arrives.
    stop();
    try {
      await authClient.signOut();
    } catch {
      connect();
      toast.error(m.error_sign_out());
      return;
    }
    await router.invalidate();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            presentation === "sidebar" ? (
              <SidebarMenuButton size="lg" tooltip={m.account_menu()} />
            ) : (
              <Button variant="ghost" size="icon" aria-label={m.account_menu()} />
            )
          }
        >
          <Avatar>
            {user?.image ? <AvatarImage src={user.image} alt="" /> : null}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          {presentation === "sidebar" ? (
            <span className="flex min-w-0 flex-col items-start">
              <span className="truncate font-medium">{displayName || m.account()}</span>
              {user?.email ? (
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              ) : null}
            </span>
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side={presentation === "sidebar" && !isMobile ? "right" : "bottom"}
          sideOffset={4}
          className="w-56"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col">
              <P size="sm" className="font-medium text-foreground">
                {displayName || m.account()}
              </P>
              {user?.email ? <Caption>{user.email}</Caption> : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {user?.id ? (
              <DropdownMenuItem
                onSelect={() => setOpenMobile(false)}
                render={<Link to="/players/$playerId" params={{ playerId: user.id }} />}
              >
                <HugeiconsIcon icon={UserIcon} />
                {m.profile()}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => setRulesOpen(true)}>
              <HugeiconsIcon icon={BookOpen01Icon} />
              {m.rules()}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setOpenMobile(false);
                startTutorial();
              }}
            >
              <HugeiconsIcon icon={PlayCircleIcon} />
              {m.tutorial()}
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem
              checked={soundsEnabled}
              onCheckedChange={setGameSoundsEnabled}
            >
              <HugeiconsIcon icon={soundsEnabled ? VolumeHighIcon : VolumeOffIcon} />
              {m.sound_effects()}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={reduceMotion}
              onCheckedChange={(checked) => reducedMotion.set(checked ? "true" : "false")}
            >
              <HugeiconsIcon icon={Motion01Icon} />
              {m.reduce_motion()}
            </DropdownMenuCheckboxItem>
            <LanguageSubmenu />
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={handleSignOut}>
              <HugeiconsIcon icon={Logout02FreeIcons} />
              {m.sign_out()}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <GameRulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
    </>
  );
}
