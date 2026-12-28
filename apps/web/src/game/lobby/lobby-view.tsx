import type { ReactNode } from "react";
import { useIsMobile } from "#/hooks/use-mobile";
import { DealSummary } from "#/game/deal/deal-summary";
import { RoomShare } from "./room-share";
import { type CompletedGameSnapshot } from "#/realtime/game-lobby-state";
import {
  MAX_PLAYERS,
  type DealingChoiceRequest,
  type GameSnapshot,
  type GameMode,
  type PlayerSnapshot,
  type RoomSnapshot,
  type SocialState,
} from "@compositions/protocol";
import AddCircleIcon from "@hugeicons/core-free-icons/AddCircleIcon";
import Login02Icon from "@hugeicons/core-free-icons/Login02Icon";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
import ZapIcon from "@hugeicons/core-free-icons/ZapIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { DealChoicePanel, type DealChoiceState } from "#/game/deal/deal-choice-panel";
import { PlayerEmotePicker } from "#/game/players/player-emotes";
import { PlayerStrip } from "#/game/players/player-strip";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "#/components/ui/empty";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "#/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "#/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { LobbyLayout } from "./lobby-layout";
import { TitleScreen } from "./title-screen";
import { H2 } from "#/components/typography";
import { isCompleteRoomCode, ROOM_CODE_LENGTH } from "#/lib/room-code";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type RoomActions = {
  canCreateRoom: boolean;
  canJoinRoom: boolean;
  canLeaveRoom: boolean;
  canStartGame: boolean;
  canSelectGameMode?: boolean;
};

type GameLobbyViewProps = {
  room: RoomSnapshot | null;
  game: GameSnapshot | null;
  completedGame: CompletedGameSnapshot | null;
  players: PlayerSnapshot[];
  roomCode: string;
  gameMode?: GameMode;
  roomActions: RoomActions;
  rematchAction?: ReactNode;
  dealChoice: DealChoiceState;
  onRoomCodeChange: (roomCode: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (roomCode: string) => void;
  onGameModeChange?: (gameMode: GameMode) => void;
  onStartGame: () => void;
  onChooseDealing: (choice: DealingChoiceRequest) => void;
  onLeaveRoom: () => void;
  onSendEmote: (emoji: string) => void;
  social?: SocialState;
  currentPlayerId?: string;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
};

export function GameLobbyView({
  room,
  game,
  completedGame,
  players,
  roomCode,
  gameMode = "full",
  roomActions,
  rematchAction,
  dealChoice,
  onRoomCodeChange,
  onGameModeChange,
  onCreateRoom,
  onJoinRoom,
  onStartGame,
  onChooseDealing,
  onLeaveRoom,
  onSendEmote,
  social,
  currentPlayerId,
  onSendFriendRequest,
}: GameLobbyViewProps) {
  const { canCreateRoom, canJoinRoom, canLeaveRoom, canStartGame, canSelectGameMode } = roomActions;
  const victorPlayerId = completedGame?.game.players[completedGame.game.roundWinnerIndex]?.playerId;
  const victor = players.find((player) => player.playerId === victorPlayerId) ?? null;
  const isMobile = useIsMobile();
  const connectedCount = players.filter((player) => player.connected).length;
  const guestTable = players.some((player) => player.isGuest);
  const isHost = Boolean(room && currentPlayerId === room.hostPlayerId);
  const canSubmitRoomCode = canJoinRoom && isCompleteRoomCode(roomCode);

  if (!room) {
    return (
      <TitleScreen>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmitRoomCode) {
              onJoinRoom(roomCode.trim());
            }
          }}
        >
          <Button
            type="button"
            size="hero"
            className="w-full"
            onClick={onCreateRoom}
            disabled={!canCreateRoom}
          >
            <HugeiconsIcon icon={AddCircleIcon} data-icon="inline-start" />
            {m.create_room()}
          </Button>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="room-code" className="sr-only">
                {m.room_code()}
              </FieldLabel>
              <InputGroup variant="code" className="h-13 overflow-hidden">
                <InputGroupInput
                  id="room-code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={roomCode}
                  onChange={(event) => onRoomCodeChange(event.target.value.toUpperCase())}
                  placeholder={m.room_code()}
                  maxLength={ROOM_CODE_LENGTH}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={!canSubmitRoomCode}
                  >
                    <HugeiconsIcon icon={Login02Icon} data-icon="inline-start" />
                    <span className="@max-[19rem]/field-group:sr-only">{m.join()}</span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </FieldGroup>
        </form>
      </TitleScreen>
    );
  }
  const roomBanner = (
    <Item variant="banner" className="flex-nowrap">
      <ItemContent>
        <ItemDescription>{m.room_code()}</ItemDescription>
        <ItemTitle>
          <H2 size="code" className="tabular-nums">
            {room.code}
          </H2>
        </ItemTitle>
      </ItemContent>
      <ItemActions className="relative">
        <RoomShare code={room.code} />
      </ItemActions>
    </Item>
  );
  const leaveRoom = (
    <Button
      type="button"
      variant="outline"
      size="lg"
      onClick={onLeaveRoom}
      disabled={!canLeaveRoom}
    >
      {m.leave_room()}
    </Button>
  );
  const seatList = (
    <PlayerStrip
      presentation="lobby"
      players={players}
      game={game}
      readyPlayerIds={room.rematch?.readyPlayerIds}
      dealerIndex={dealChoice.pendingDealChoice?.dealerIndex}
      currentPlayerId={currentPlayerId}
      social={social}
      onSendFriendRequest={onSendFriendRequest}
    />
  );
  const onlineCount = (
    <Badge variant="secondary">
      <span>
        <AnimatedNumber value={connectedCount} />/{players.length} {m.online()}
      </span>
    </Badge>
  );

  if (dealChoice.pendingDealChoice) {
    // Keep the cut and order controls in place across an orientation change.
    // On small screens the chooser can still see the table or leave via the header.
    const compact = isMobile && dealChoice.isDealChooser;
    const table = (
      <div className="@container flex min-w-0 flex-col gap-3">
        {roomBanner}
        {seatList}
        {leaveRoom}
      </div>
    );
    return (
      <LobbyLayout compact={compact}>
        <DealChoicePanel
          players={players}
          dealChoice={dealChoice}
          onChooseDealing={onChooseDealing}
        />
        {compact ? (
          <DealSummary
            title={m.lobby()}
            icon={<HugeiconsIcon icon={UserGroupIcon} />}
            description={
              <>
                {m.players()} · {connectedCount}/{players.length} {m.online()}
              </>
            }
            onSendEmote={onSendEmote}
          >
            {table}
          </DealSummary>
        ) : (
          <Card className="min-w-0">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>{m.lobby()}</CardTitle>
                {onlineCount}
                <PlayerEmotePicker onSendEmote={onSendEmote} />
              </div>
            </CardHeader>
            <CardContent>{table}</CardContent>
          </Card>
        )}
      </LobbyLayout>
    );
  }
  return (
    <LobbyLayout>
      <div className="@container flex min-w-0 flex-col gap-5">
        <Card className="min-w-0" data-lobby>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>{m.lobby()}</CardTitle>
              {onlineCount}
            </div>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "grid gap-5 max-tablet:gap-y-3.5 compact-rematch:gap-y-3 compact-lobby:gap-y-2",
                "compact-rematch:compact-lobby:gap-y-2 compact-rematch:**:data-[slot=field-legend]:sr-only compact-rematch:**:data-[slot=field-description]:sr-only",
              )}
            >
              {roomBanner}
              {isHost ? (
                <FieldSet density="tight">
                  <FieldLegend variant="label">{m.game_mode()}</FieldLegend>
                  <ToggleGroup
                    deselectable={false}
                    value={[guestTable ? "quick" : gameMode]}
                    onValueChange={(value) => {
                      const nextMode = value[0];
                      if (nextMode === "quick" || nextMode === "full") {
                        onGameModeChange?.(nextMode);
                      }
                    }}
                    disabled={!canSelectGameMode}
                    variant="outline"
                    spacing={0}
                    className="grid w-full grid-cols-2"
                    aria-label={m.game_mode()}
                  >
                    <ToggleGroupItem value="full" disabled={guestTable}>
                      <HugeiconsIcon icon={RankingIcon} data-icon="inline-start" />
                      {m.ranked()}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="quick">
                      <HugeiconsIcon icon={ZapIcon} data-icon="inline-start" />
                      {m.quick_mode()}
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <FieldDescription>
                    {guestTable
                      ? m.guest_quick_only()
                      : gameMode === "quick"
                        ? m.quick_game_description()
                        : m.full_game_description()}
                  </FieldDescription>
                </FieldSet>
              ) : (
                <div
                  className="flex items-center justify-between gap-2 text-sm font-medium"
                  role="status"
                >
                  {m.game_mode()}
                  <Badge variant="secondary">
                    <HugeiconsIcon
                      icon={guestTable || gameMode === "quick" ? ZapIcon : RankingIcon}
                    />
                    {guestTable || gameMode === "quick" ? m.quick_mode() : m.ranked()}
                  </Badge>
                </div>
              )}
              {!isHost && guestTable ? (
                <FieldDescription>{m.guest_quick_only()}</FieldDescription>
              ) : null}
              {rematchAction}
              <div
                className={cn(
                  "grid gap-2.5 @max-guide:*:px-2 @max-guide:*:text-score-sm",
                  "max-tablet:compact-lobby:gap-2 max-tablet:compact-lobby:*:h-11 tablet:short-landscape:*:h-10",
                  isHost && "grid-cols-2",
                )}
              >
                {isHost ? (
                  <Button
                    type="button"
                    size="lg"
                    variant={rematchAction ? "secondary" : "default"}
                    onClick={onStartGame}
                    disabled={!canStartGame}
                  >
                    {m.start_game()}
                  </Button>
                ) : null}
                {leaveRoom}
              </div>
              {completedGame ? (
                <Alert>
                  <HugeiconsIcon icon={RankingIcon} />
                  <AlertTitle>{m.last_winner()}</AlertTitle>
                  <AlertDescription>
                    {m.winner_in_round({
                      name: victor?.name ?? m.a_player(),
                      round: completedGame.game.round,
                    })}
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="@container flex min-w-0 flex-col gap-5">
        <Card className="min-w-0">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>{m.players()}</CardTitle>
                <CardDescription className="compact-lobby:hidden">
                  {players.length
                    ? `${m.seats()} · ${players.length}/${MAX_PLAYERS}`
                    : m.no_room_yet()}
                </CardDescription>
              </div>
              {players.length ? (
                <div className="flex items-center gap-2">
                  <PlayerEmotePicker onSendEmote={onSendEmote} />
                </div>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="min-w-0">
            {players.length ? (
              seatList
            ) : (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={UserGroupIcon} />
                  </EmptyMedia>
                  <EmptyDescription>{m.create_or_join_room()}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      </div>
    </LobbyLayout>
  );
}
