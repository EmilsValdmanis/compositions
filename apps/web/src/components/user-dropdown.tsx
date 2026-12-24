import { useState } from "react";
import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
import Logout02FreeIcons from "@hugeicons/core-free-icons/Logout02Icon";
import Motion01Icon from "@hugeicons/core-free-icons/Motion01Icon";
import PlayCircleIcon from "@hugeicons/core-free-icons/PlayCircleIcon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import VibrateIcon from "@hugeicons/core-free-icons/VibrateIcon";
import VibrateOffIcon from "@hugeicons/core-free-icons/VibrateOffIcon";
import VolumeHighIcon from "@hugeicons/core-free-icons/VolumeHighIcon";
import VolumeOffIcon from "@hugeicons/core-free-icons/VolumeOffIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, getRouteApi, useRouter } from "@tanstack/react-router";
import { usePreference } from "@ui-sdk/react/preferences";
import { toast } from "#/components/ui/toast";
import { GameRulesDialog } from "#/components/game/game-rules-dialog";
import { useGameOnboarding } from "#/components/game/game-onboarding-provider";
import { useGameCommands } from "#/components/game-websocket-provider";
import { LanguageSubmenu } from "#/components/language-switcher";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "#/components/ui/alert-dialog";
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
import { hasHaptics, setGameHapticsEnabled } from "#/lib/haptics";
import { gameHaptics, gameSounds, reducedMotion } from "#/lib/preferences";
import { getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const rootRouteApi = getRouteApi("__root__");

export function UserDropdown({ presentation = "button" }: { presentation?: "button" | "sidebar" }) {
  const { session } = rootRouteApi.useRouteContext();
  const { isMobile, setOpenMobile } = useSidebar();
  const router = useRouter();
  const { startTutorial } = useGameOnboarding();
  const { connect, stop } = useGameCommands();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const hapticsEnabled = usePreference(gameHaptics).value === "true";
  const soundsEnabled = usePreference(gameSounds).value === "true";
  const reduceMotion = usePreference(reducedMotion).value === "true";

  const user = session?.user;
  const subtitle = user?.isGuest ? m.guest() : user?.email;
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
              <SidebarMenuButton
                size="lg"
                data-account=""
                tooltip={m.account_menu()}
                aria-label={m.account_menu()}
              />
            ) : (
              <Button variant="raised" size="icon" aria-label={m.account_menu()} />
            )
          }
        >
          <Avatar>
            {user?.image ? <AvatarImage src={user.image} alt="" /> : null}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          {presentation === "sidebar" ? (
            <span className="flex min-w-0 flex-col items-start group-data-[collapsible=icon]:hidden">
              <span className="max-w-full truncate font-bold">{displayName || m.account()}</span>
              {subtitle ? (
                <span className="max-w-full truncate text-xs text-muted-foreground">
                  {subtitle}
                </span>
              ) : null}
            </span>
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side={presentation === "sidebar" && !isMobile ? "right" : "bottom"}
          sideOffset={8}
          data-account-options=""
          className="w-64 max-w-[calc(100vw-1rem)]"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <div className="flex min-w-0 items-center gap-3">
                <Avatar>
                  {user?.image ? <AvatarImage src={user.image} alt="" /> : null}
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <P size="sm" className="truncate font-bold text-brand">
                    {displayName || m.account()}
                  </P>
                  {subtitle ? <Caption className="block truncate">{subtitle}</Caption> : null}
                </div>
              </div>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {user?.id && !user.isGuest ? (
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
            {hasHaptics() ? (
              <DropdownMenuCheckboxItem
                checked={hapticsEnabled}
                onCheckedChange={setGameHapticsEnabled}
              >
                <HugeiconsIcon icon={hapticsEnabled ? VibrateIcon : VibrateOffIcon} />
                {m.haptic_feedback()}
              </DropdownMenuCheckboxItem>
            ) : null}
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
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => (user?.isGuest ? setConfirmLogout(true) : void handleSignOut())}
            >
              <HugeiconsIcon icon={Logout02FreeIcons} />
              {m.sign_out()}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {user?.isGuest ? (
        <AlertDialog open={confirmLogout} onOpenChange={setConfirmLogout}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{m.guest_logout_title()}</AlertDialogTitle>
              <AlertDialogDescription>{m.guest_logout_hint()}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  setConfirmLogout(false);
                  void handleSignOut();
                }}
              >
                {m.sign_out()}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
      <GameRulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
    </>
  );
}
