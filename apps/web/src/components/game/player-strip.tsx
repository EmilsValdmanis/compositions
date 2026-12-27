import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import Cards01Icon from "@hugeicons/core-free-icons/Cards01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import SkullIcon from "@hugeicons/core-free-icons/SkullIcon";
import Sorting05Icon from "@hugeicons/core-free-icons/Sorting05Icon";
import UndoIcon from "@hugeicons/core-free-icons/UndoIcon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import UserMultipleIcon from "@hugeicons/core-free-icons/UserMultipleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { inProgress } from "@compositions/game";
import { Link } from "@tanstack/react-router";
import { use } from "react";
import { toast } from "#/components/ui/toast";
import { type GameSnapshot, type PlayerSnapshot, type SocialState } from "@compositions/protocol";
import { useOptionalGameSelector } from "#/components/game-websocket-provider";
import { PlayerEmoteBubble } from "#/components/game/player-emotes";
import { BoardSelection } from "#/components/game/use-board-selection";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export function TurnIndicator() {
  return <span aria-hidden="true" className="player-turn-indicator" />;
}

export function SeatPortrait({ player }: { player: Pick<PlayerSnapshot, "seat" | "name"> }) {
  return (
    <img
      src={`/tide/seat-${player.seat}.svg`}
      alt={player.name}
      className="size-full rounded-full"
    />
  );
}

function PlayerAvatar({
  player,
  compactOnMobile = false,
  currentPlayerId,
  social,
  onSendFriendRequest,
}: {
  player: PlayerSnapshot;
  compactOnMobile?: boolean;
  currentPlayerId?: string;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
}) {
  const subscribedSocial = useOptionalGameSelector(({ social: current }) => {
    if (social || !player.userId) {
      return { isSelf: false, isFriend: false, requestSent: false, requestReceived: false };
    }
    return {
      isSelf: current.userId === player.userId,
      isFriend: current.friends.some((friend) => friend.id === player.userId),
      requestSent: current.outgoingFriendRequestUserIds.includes(player.userId),
      requestReceived: current.incomingFriendRequests.some(
        (request) => request.user.id === player.userId,
      ),
    };
  });
  const isSelf =
    player.playerId === currentPlayerId ||
    (social ? Boolean(player.userId && player.userId === social.userId) : subscribedSocial.isSelf);
  const hand = isSelf ? use(BoardSelection)?.handMenu : null;
  const isFriend = social
    ? social.friends.some((friend) => friend.id === player.userId)
    : subscribedSocial.isFriend;
  const requestSent = social
    ? social.outgoingFriendRequestUserIds.includes(player.userId ?? "")
    : subscribedSocial.requestSent;
  const requestReceived = social
    ? social.incomingFriendRequests.some((request) => request.user.id === player.userId)
    : subscribedSocial.requestReceived;

  async function addFriend() {
    if (!player.userId || !onSendFriendRequest) return;
    try {
      await onSendFriendRequest(player.userId);
      toast.success(m.friend_request_sent());
    } catch {
      toast.error(m.social_action_failed());
    }
  }

  const avatar = (
    <Avatar className={cn("shrink-0", compactOnMobile ? "size-8 xl:size-10" : null)}>
      {player.imageUrl ? <AvatarImage src={player.imageUrl} alt={player.name} /> : null}
      <AvatarFallback>
        <SeatPortrait player={player} />
      </AvatarFallback>
      <AvatarBadge
        variant={player.connected ? "default" : "destructive"}
        title={player.connected ? m.friend_online() : m.friend_offline()}
      />
    </Avatar>
  );

  if (!player.userId && !hand) return avatar;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={m.open_player_menu({ name: player.name })}
          />
        }
      >
        {avatar}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{player.name}</DropdownMenuLabel>
          {hand ? (
            <DropdownMenuItem onSelect={hand.sort}>
              <HugeiconsIcon icon={Sorting05Icon} />
              {hand.byRank ? m.board_sort_rank() : m.board_sort_suit()}
            </DropdownMenuItem>
          ) : null}
          {hand?.clear ? (
            <DropdownMenuItem onSelect={hand.clear}>
              <HugeiconsIcon icon={Cancel01Icon} />
              {m.board_cancel()}
            </DropdownMenuItem>
          ) : null}
          {hand?.reset ? (
            <DropdownMenuItem onSelect={hand.reset}>
              <HugeiconsIcon icon={UndoIcon} />
              {m.reset()}
            </DropdownMenuItem>
          ) : null}
          {player.userId ? (
            <DropdownMenuItem
              render={<Link to="/players/$playerId" params={{ playerId: player.userId }} />}
            >
              <HugeiconsIcon icon={UserIcon} />
              {m.view_profile()}
            </DropdownMenuItem>
          ) : null}
          {!isSelf && player.userId && onSendFriendRequest ? (
            <DropdownMenuItem
              disabled={isFriend || requestSent || requestReceived}
              onSelect={() => void addFriend()}
            >
              <HugeiconsIcon icon={isFriend ? UserMultipleIcon : UserAdd01Icon} />
              {isFriend
                ? m.already_friends()
                : requestSent
                  ? m.request_sent()
                  : requestReceived
                    ? m.friend_request_received()
                    : m.add_friend()}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PlayerStrip({
  players,
  game,
  readyPlayerIds,
  dealerIndex = game?.dealerIndex,
  stagedCardCount = 0,
  showHostBadges = true,
  showTurnIndicator = true,
  mobileHorizontal = false,
  presentation = "default",
  currentPlayerId,
  social,
  onSendFriendRequest,
}: {
  players: PlayerSnapshot[];
  game: GameSnapshot | null;
  readyPlayerIds?: string[];
  dealerIndex?: number;
  stagedCardCount?: number;
  showHostBadges?: boolean;
  showTurnIndicator?: boolean;
  mobileHorizontal?: boolean;
  presentation?: "default" | "menu" | "board";
  currentPlayerId?: string;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
}) {
  const playerStates = game?.players ?? [];
  const isMenu = presentation === "menu";
  const isBoard = presentation === "board";
  return (
    <ItemGroup
      data-presentation={presentation}
      className={cn(
        "grid max-w-full min-w-0",
        isBoard || isMenu
          ? "overflow-visible"
          : mobileHorizontal
            ? "auto-cols-[minmax(9rem,1fr)] grid-flow-col overflow-x-auto overscroll-x-contain xl:auto-cols-auto xl:grid-flow-row xl:overflow-visible"
            : "min-h-0 flex-1 content-start overflow-y-auto overscroll-y-contain",
      )}
    >
      {players.map((player) => {
        const gamePlayer = playerStates.find((item) => item.playerId === player.playerId);
        const isTurn = game?.turn.playerId === player.playerId;
        const handCount =
          gamePlayer && Math.max(0, gamePlayer.handCount - (isTurn ? stagedCardCount : 0));
        // A preview can leave one card for the final discard. Wait for the settled hand.
        const lastCard =
          isBoard &&
          game?.phase === inProgress &&
          !player.forfeited &&
          gamePlayer?.handCount === 1 &&
          !(isTurn && game.turn.hasDrawn);
        const showActiveTurn = showTurnIndicator && isTurn && !player.forfeited;
        const ready = readyPlayerIds?.includes(player.playerId);
        const marker = ready
          ? m.player_ready({ name: player.name })
          : player.seat === dealerIndex && !player.forfeited
            ? m.dealer_named({ name: player.name })
            : null;
        return (
          <Item
            key={player.playerId}
            role="listitem"
            aria-current={showActiveTurn ? "true" : undefined}
            data-active-turn={showActiveTurn ? "true" : undefined}
            variant={isMenu || isBoard ? "default" : "outline"}
            size="xs"
            className="relative isolate max-w-full min-w-0 flex-nowrap"
          >
            {showActiveTurn ? <TurnIndicator /> : null}
            {marker ? (
              <span
                className="seat-marker"
                data-ready={ready || undefined}
                role="img"
                aria-label={marker}
                title={marker}
              >
                <HugeiconsIcon
                  icon={ready ? Tick02Icon : Cards01Icon}
                  strokeWidth={ready ? 3 : 2}
                  aria-hidden="true"
                />
              </span>
            ) : null}
            {player.activeEmote ? (
              <PlayerEmoteBubble
                key={player.activeEmote.id}
                playerName={player.name}
                emote={player.activeEmote}
              />
            ) : null}
            <ItemMedia>
              <PlayerAvatar
                player={player}
                compactOnMobile={mobileHorizontal || isMenu}
                currentPlayerId={currentPlayerId}
                social={social}
                onSendFriendRequest={onSendFriendRequest}
              />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="w-full" title={player.name}>
                <span className="truncate">
                  {isBoard ? player.name.trim().split(/\s+/, 1)[0] : player.name}
                </span>
                {player.isGuest ? (
                  <span className={isMenu || isBoard ? "sr-only" : "guest-badge"}>{m.guest()}</span>
                ) : null}
                {showActiveTurn ? (
                  <span
                    role="status"
                    aria-label={m.player_turn({ name: player.name })}
                    className="sr-only"
                  />
                ) : null}
              </ItemTitle>
            </ItemContent>
            <ItemActions className="min-w-max shrink-0 flex-nowrap justify-end">
              {player.forfeited ? (
                <HugeiconsIcon
                  icon={SkullIcon}
                  className="size-5 shrink-0 text-destructive"
                  aria-label={m.player_forfeited({ name: player.name })}
                />
              ) : null}
              {showHostBadges && player.isHost ? (
                <Badge variant="secondary" data-host-badge title={m.host()}>
                  <img src="/tide/crown.svg" width={18} height={14} alt="" />
                  <span>{m.host()}</span>
                </Badge>
              ) : null}
              {handCount !== undefined ? (
                <Badge
                  variant={isBoard ? "ghost" : showActiveTurn ? "default" : "outline"}
                  aria-label={
                    lastCard
                      ? m.player_cards_left({ name: player.name, count: 1 })
                      : m.cards_count({ count: handCount })
                  }
                  data-card-motion-player={player.playerId}
                  data-last-card={lastCard || undefined}
                >
                  <AnimatedNumber value={handCount} />
                  <HugeiconsIcon icon={Cards02Icon} aria-hidden="true" />
                </Badge>
              ) : null}
            </ItemActions>
          </Item>
        );
      })}
    </ItemGroup>
  );
}
