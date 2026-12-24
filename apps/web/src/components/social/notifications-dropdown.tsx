import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import GameController03Icon from "@hugeicons/core-free-icons/GameController03Icon";
import Notification02Icon from "@hugeicons/core-free-icons/Notification02Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "#/components/ui/toast";
import { useGameWebSocket } from "#/components/game-websocket-provider";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "#/components/ui/popover";
import { ScrollArea } from "#/components/ui/scroll-area";
import { getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export function NotificationsDropdown() {
  const { state, respondFriendRequest, respondGameInvite } = useGameWebSocket(({ social }) => ({
    social,
  }));
  const navigate = useNavigate();
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const friendRequests = state.social.incomingFriendRequests;
  const gameInvites = state.social.gameInvites
    .map((invite) => ({ invite, expiresAt: Date.parse(invite.expiresAt) }))
    .filter(({ expiresAt }) => expiresAt > currentTime);
  const nextExpiry = gameInvites.reduce(
    (earliest, { expiresAt }) => Math.min(earliest, expiresAt),
    Infinity,
  );
  const notificationCount = friendRequests.length + gameInvites.length;

  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;

    const timeout = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.max(0, nextExpiry - Date.now() + 1),
    );
    return () => window.clearTimeout(timeout);
  }, [currentTime, nextExpiry]);

  async function respond(id: string, action: () => Promise<unknown>, successMessage: string) {
    setPendingIds((current) => new Set(current).add(id));
    try {
      await action();
      toast.success(successMessage);
    } catch {
      toast.error(m.social_action_failed());
    }
    setPendingIds((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }

  async function acceptGameInvite(inviteId: string) {
    const result = await respondGameInvite(inviteId, true);
    await navigate({ to: "/" });
    return result;
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="raised"
            size="icon"
            aria-label={m.notifications()}
            className="relative"
          />
        }
      >
        <HugeiconsIcon icon={Notification02Icon} strokeWidth={2} />
        {notificationCount > 0 ? (
          <Badge
            variant="destructive"
            data-count=""
            className="absolute -top-1 -right-1 h-5 min-w-5 justify-center"
          >
            {notificationCount > 9 ? "9+" : notificationCount}
          </Badge>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        data-notifications=""
        className="grid max-h-(--available-height) w-[min(24rem,calc(100vw-1rem))] grid-rows-[auto_minmax(0,1fr)] overflow-y-auto overscroll-contain"
      >
        <PopoverHeader>
          <PopoverTitle>
            <span className="flex items-center gap-2 text-base font-bold text-brand">
              <HugeiconsIcon icon={Notification02Icon} className="size-5" />
              {m.notifications()}
            </span>
          </PopoverTitle>
        </PopoverHeader>

        {notificationCount === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Notification02Icon} />
              </EmptyMedia>
              <EmptyTitle>{m.no_notifications()}</EmptyTitle>
              <EmptyDescription>{m.no_notifications_description()}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="min-h-0 max-h-108">
            <ItemGroup>
              {friendRequests.map((request) => {
                const pending = pendingIds.has(request.id);
                return (
                  <Item role="listitem" key={request.id} variant="muted" size="xs">
                    <ItemMedia>
                      <Avatar>
                        {request.user.imageUrl ? (
                          <AvatarImage src={request.user.imageUrl} alt={request.user.name} />
                        ) : null}
                        <AvatarFallback>{getUserInitials(request.user.name)}</AvatarFallback>
                      </Avatar>
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle>{m.friend_request()}</ItemTitle>
                      <ItemDescription className="wrap-anywhere">
                        {m.friend_request_from({ name: request.user.name })}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        disabled={pending}
                        aria-label={m.decline()}
                        onClick={() =>
                          void respond(
                            request.id,
                            () => respondFriendRequest(request.id, false),
                            m.friend_request_declined(),
                          )
                        }
                      >
                        <HugeiconsIcon icon={Cancel01Icon} />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        disabled={pending}
                        aria-label={m.accept()}
                        onClick={() =>
                          void respond(
                            request.id,
                            () => respondFriendRequest(request.id, true),
                            m.friend_request_accepted(),
                          )
                        }
                      >
                        <HugeiconsIcon icon={Tick02Icon} />
                      </Button>
                    </ItemActions>
                  </Item>
                );
              })}

              {gameInvites.map(({ invite }) => {
                const pending = pendingIds.has(invite.id);
                return (
                  <Item role="listitem" key={invite.id} variant="muted" size="xs">
                    <ItemMedia>
                      <Avatar>
                        {invite.user.imageUrl ? (
                          <AvatarImage src={invite.user.imageUrl} alt={invite.user.name} />
                        ) : null}
                        <AvatarFallback>{getUserInitials(invite.user.name)}</AvatarFallback>
                      </Avatar>
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle>
                        <HugeiconsIcon icon={GameController03Icon} />
                        {m.game_invite()}
                      </ItemTitle>
                      <ItemDescription className="wrap-anywhere">
                        {m.game_invite_from({ name: invite.user.name, roomCode: invite.roomCode })}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        disabled={pending}
                        aria-label={m.decline()}
                        onClick={() =>
                          void respond(
                            invite.id,
                            () => respondGameInvite(invite.id, false),
                            m.game_invite_declined(),
                          )
                        }
                      >
                        <HugeiconsIcon icon={Cancel01Icon} />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        disabled={pending}
                        aria-label={m.accept()}
                        onClick={() =>
                          void respond(
                            invite.id,
                            () => acceptGameInvite(invite.id),
                            m.game_invite_accepted(),
                          )
                        }
                      >
                        <HugeiconsIcon icon={Tick02Icon} />
                      </Button>
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}
