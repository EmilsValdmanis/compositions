import { ChevronDownIcon, RankingIcon, UndoIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type GameSnapshot, type PlayerSnapshot, type SocialState } from "@compositions/protocol";
import { MobilePlayerEmotes, PlayerEmotePicker } from "#/components/game/player-emotes";
import { PlayerStrip, TurnIndicator } from "#/components/game/player-strip";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "#/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { P } from "#/components/typography";
import { cn, getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

function SpectatorCount({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <Badge variant="outline" aria-label={`${m.spectators()}: ${count}`}>
      <HugeiconsIcon icon={ViewIcon} data-icon="inline-start" />
      <AnimatedNumber value={count} />
    </Badge>
  );
}

type ScoreboardProps = { game: GameSnapshot; players: PlayerSnapshot[] };

function ScoreboardTable({ game, players }: ScoreboardProps) {
  const rows = game.players
    .toSorted((left, right) => left.totalPoints - right.totalPoints)
    .map((playerState, index) => ({
      rank: index + 1,
      playerState,
      player: players.find((player) => player.playerId === playerState.playerId),
    }));

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>#</TableHead>
          <TableHead>{m.player()}</TableHead>
          <TableHead className="text-right">{m.score()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ rank, player, playerState }) => (
          <TableRow key={playerState.playerId}>
            <TableCell>{rank}</TableCell>
            <TableCell>
              <div className="flex min-w-0 items-center gap-2">
                <Avatar size="sm">
                  {player?.imageUrl ? (
                    <AvatarImage src={player.imageUrl} alt={player.name} />
                  ) : null}
                  <AvatarFallback>
                    {getUserInitials(player?.name ?? m.unknown_player())}
                  </AvatarFallback>
                  {player ? (
                    <AvatarBadge
                      variant={player.connected ? "default" : "destructive"}
                      title={player.connected ? m.friend_online() : m.friend_offline()}
                    />
                  ) : null}
                </Avatar>
                <P size="sm" className="max-w-36 truncate font-medium" title={player?.name}>
                  {player?.name ?? m.unknown_player()}
                </P>
              </div>
            </TableCell>
            <TableCell className="text-right">
              <AnimatedNumber value={playerState.totalPoints} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function GameScoreboard(props: ScoreboardProps) {
  return (
    <Popover>
      <PopoverTrigger
        render={<Button type="button" variant="outline" size="icon-sm" aria-label={m.results()} />}
      >
        <HugeiconsIcon icon={RankingIcon} strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-[min(24rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain"
      >
        <PopoverHeader>
          <PopoverTitle className="flex items-center">
            <HugeiconsIcon
              icon={RankingIcon}
              className="mr-2 size-4 text-muted-foreground"
              data-slot="scoreboard-title-icon"
              aria-hidden="true"
            />
            {m.results()}
          </PopoverTitle>
        </PopoverHeader>
        <ScoreboardTable {...props} />
      </PopoverContent>
    </Popover>
  );
}

export function GameBoardPlayers({
  players,
  game,
  hasDraftedCompositions,
  showTurnIndicator = true,
  compactOnMobile = false,
  onResetDraftCompositions,
  onSendEmote,
  currentPlayerId,
  spectatorCount = 0,
  canSendEmote = true,
  social,
  onSendFriendRequest,
}: {
  players: PlayerSnapshot[];
  game: GameSnapshot | null;
  hasDraftedCompositions: boolean;
  showTurnIndicator?: boolean;
  compactOnMobile?: boolean;
  onResetDraftCompositions: () => void;
  onSendEmote: (emoji: string) => void;
  currentPlayerId?: string;
  spectatorCount?: number;
  canSendEmote?: boolean;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
}) {
  const turnPlayer = players.find((player) => player.playerId === game?.turn.playerId);
  const showActiveTurnSummary = Boolean(showTurnIndicator && turnPlayer && !turnPlayer.forfeited);
  return (
    <>
      {compactOnMobile && canSendEmote ? <MobilePlayerEmotes players={players} /> : null}
      <Card
        size="sm"
        className={cn(
          "min-w-0 shrink-0 xl:grow",
          !compactOnMobile && "[@media(max-height:600px)]:h-full",
        )}
      >
        <CardHeader className={cn("items-center", compactOnMobile && "flex")}>
          {compactOnMobile ? (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    className="relative isolate h-10 min-w-0 flex-1 justify-start xl:hidden"
                  />
                }
              >
                {showActiveTurnSummary ? <TurnIndicator /> : null}
                {turnPlayer ? (
                  <span className="truncate font-medium">{turnPlayer.name}</span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
                <HugeiconsIcon icon={ChevronDownIcon} className="ml-auto size-4" />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                aria-label={m.players()}
                className="max-h-(--available-height) overflow-y-auto overscroll-contain"
              >
                <PlayerStrip
                  players={players}
                  game={game}
                  presentation="menu"
                  showHostBadges={false}
                  showTurnIndicator={showTurnIndicator}
                  emoteClassName="hidden"
                  currentPlayerId={currentPlayerId}
                  social={social}
                  onSendFriendRequest={onSendFriendRequest}
                />

                {hasDraftedCompositions ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={onResetDraftCompositions}
                    className="mt-2 w-full"
                    size="lg"
                  >
                    <HugeiconsIcon icon={UndoIcon} strokeWidth={2} data-icon="inline-start" />
                    {m.reset()}
                  </Button>
                ) : null}
              </PopoverContent>
            </Popover>
          ) : null}
          <CardTitle className={compactOnMobile ? "hidden xl:block" : undefined}>
            {m.players()}
          </CardTitle>
          <CardAction className="ml-auto self-center">
            <div className={cn("flex items-center gap-2", compactOnMobile && "max-xl:gap-1")}>
              <SpectatorCount count={spectatorCount} />
              {canSendEmote ? (
                <PlayerEmotePicker
                  onSendEmote={onSendEmote}
                  className={compactOnMobile ? "max-xl:order-last" : undefined}
                />
              ) : null}
              {game ? <GameScoreboard game={game} players={players} /> : null}
            </div>
          </CardAction>
        </CardHeader>
        <CardContent
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col",
            compactOnMobile ? "hidden xl:flex" : "flex",
          )}
        >
          <PlayerStrip
            players={players}
            game={game}
            showHostBadges={false}
            showTurnIndicator={showTurnIndicator}
            emoteClassName={compactOnMobile ? "hidden xl:grid" : undefined}
            currentPlayerId={currentPlayerId}
            social={social}
            onSendFriendRequest={onSendFriendRequest}
          />

          {hasDraftedCompositions ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onResetDraftCompositions}
              className="mt-auto w-full"
              size="lg"
            >
              <HugeiconsIcon icon={UndoIcon} strokeWidth={2} data-icon="inline-start" />
              {m.reset()}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
