import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import GameController03Icon from "@hugeicons/core-free-icons/GameController03Icon";
import Notification02Icon from "@hugeicons/core-free-icons/Notification02Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import type { SocialUser } from "@compositions/protocol";
import { usePendingActions } from "./use-pending-actions";
import { toast } from "#/components/ui/toast";
import { useGameWebSocket } from "#/realtime/game-websocket-provider";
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

function NotificationItem({
  user,
  title,
  description,
  pending,
  onDecline,
  onAccept,
}: {
  user: SocialUser;
  title: ReactNode;
  description: string;
  pending: boolean;
  onDecline: () => void;
  onAccept: () => void;
}) {
  return (
    <Item
      role="listitem"
      variant="muted"
      size="xs"
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] max-2xs:grid-cols-[auto_minmax(0,1fr)]"
    >
      <ItemMedia>
        <Avatar>
          {user.imageUrl ? <AvatarImage src={user.imageUrl} alt={user.name} /> : null}
          <AvatarFallback>{getUserInitials(user.name)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription expanded className="wrap-anywhere">
          {description}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="max-2xs:col-span-full max-2xs:justify-self-end">
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={pending}
          aria-label={m.decline()}
          onClick={onDecline}
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </Button>
        <Button
          type="button"
          size="icon"
          disabled={pending}
          aria-label={m.accept()}
          onClick={onAccept}
        >
          <HugeiconsIcon icon={Tick02Icon} />
        </Button>
      </ItemActions>
    </Item>
  );
}

export function NotificationsDropdown() {
  const { state, respondFriendRequest, respondGameInvite } = useGameWebSocket(({ social }) => ({
    social,
  }));
  const navigate = useNavigate();
  const { pendingIds, markPending, clearPending } = usePendingActions();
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
    markPending(id);
    try {
      await action();
      toast.success(successMessage);
    } catch {
      toast.error(m.social_action_failed());
    }
    clearPending(id);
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
          <Badge variant="counter" className="absolute -top-1 -right-1">
            {notificationCount > 9 ? "9+" : notificationCount}
          </Badge>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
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
              {friendRequests.map((request) => (
                <NotificationItem
                  key={request.id}
                  user={request.user}
                  title={m.friend_request()}
                  description={m.friend_request_from({ name: request.user.name })}
                  pending={pendingIds.has(request.id)}
                  onDecline={() =>
                    void respond(
                      request.id,
                      () => respondFriendRequest(request.id, false),
                      m.friend_request_declined(),
                    )
                  }
                  onAccept={() =>
                    void respond(
                      request.id,
                      () => respondFriendRequest(request.id, true),
                      m.friend_request_accepted(),
                    )
                  }
                />
              ))}
              {gameInvites.map(({ invite }) => (
                <NotificationItem
                  key={invite.id}
                  user={invite.user}
                  title={
                    <>
                      <HugeiconsIcon icon={GameController03Icon} />
                      {m.game_invite()}
                    </>
                  }
                  description={m.game_invite_from({
                    name: invite.user.name,
                    roomCode: invite.roomCode,
                  })}
                  pending={pendingIds.has(invite.id)}
                  onDecline={() =>
                    void respond(
                      invite.id,
                      () => respondGameInvite(invite.id, false),
                      m.game_invite_declined(),
                    )
                  }
                  onAccept={() =>
                    void respond(
                      invite.id,
                      () => acceptGameInvite(invite.id),
                      m.game_invite_accepted(),
                    )
                  }
                />
              ))}
            </ItemGroup>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}
