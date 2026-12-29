import { use } from "react";
import Sorting05Icon from "@hugeicons/core-free-icons/Sorting05Icon";
import { BoardSelection } from "#/game/board/selection-context";
import Flag02Icon from "@hugeicons/core-free-icons/Flag02Icon";
import SkullIcon from "@hugeicons/core-free-icons/SkullIcon";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { type GameSnapshot, type PlayerSnapshot, type SocialState } from "@compositions/protocol";
import { HeaderTools } from "#/components/header-tools";
import { PlayerEmotePicker } from "./player-emotes";
import { SeatPortrait } from "./seat-portrait";
import { PlayerStrip } from "./player-strip";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Avatar, AvatarBadge, AvatarFallback } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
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
import { getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

function SortHandButton() {
  const menu = use(BoardSelection)?.handMenu;
  if (!menu) return null;
  const label = menu.byRank ? m.board_sort_rank() : m.board_sort_suit();
  return (
    <Button variant="raised" size="icon" aria-label={label} title={label} onClick={menu.sort}>
      <HugeiconsIcon icon={Sorting05Icon} />
    </Button>
  );
}

function SpectatorCount({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <Badge variant="outline" className="h-7" aria-label={`${m.spectators()}: ${count}`}>
      <HugeiconsIcon icon={ViewIcon} data-icon="inline-start" />
      <AnimatedNumber value={count} />
    </Badge>
  );
}

type ScoreboardProps = { game: GameSnapshot; players: PlayerSnapshot[] };

function ScoreboardTable({ game, players }: ScoreboardProps) {
  const rows = game.players
    .toSorted(
      (left, right) =>
        left.totalPoints - right.totalPoints ||
        (players.find((p) => p.playerId === left.playerId)?.seat ?? 0) -
          (players.find((p) => p.playerId === right.playerId)?.seat ?? 0),
    )
    .map((playerState, index) => ({
      rank: index + 1,
      playerState,
      player: players.find((player) => player.playerId === playerState.playerId),
    }));

  return (
    <Table variant="compact">
      <TableHeader>
        <TableRow>
          <TableHead className="max-2xs:w-7">#</TableHead>
          <TableHead>{m.player()}</TableHead>
          <TableHead className="text-right max-2xs:w-18">{m.score()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ rank, player, playerState }) => (
          <TableRow key={playerState.playerId}>
            <TableCell>{rank}</TableCell>
            <TableCell>
              <div className="flex min-w-0 items-center gap-2">
                <Avatar size="sm">
                  {player ? (
                    <SeatPortrait player={player} />
                  ) : (
                    <AvatarFallback>{getUserInitials(m.unknown_player())}</AvatarFallback>
                  )}
                  {player && !playerState.forfeited && !player.forfeited ? (
                    <AvatarBadge
                      variant={player.connected ? "default" : "destructive"}
                      title={player.connected ? m.friend_online() : m.friend_offline()}
                    />
                  ) : null}
                </Avatar>
                <P size="sm" className="max-w-36 truncate font-bold" title={player?.name}>
                  {player?.name ?? m.unknown_player()}
                </P>
                {playerState.forfeited || player?.forfeited ? (
                  <HugeiconsIcon
                    icon={SkullIcon}
                    className="size-4 shrink-0 text-destructive"
                    aria-label={m.player_forfeited({ name: player?.name ?? m.unknown_player() })}
                  />
                ) : null}
              </div>
            </TableCell>
            <TableCell variant="score">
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
        render={<Button type="button" variant="raised" size="icon" aria-label={m.results()} />}
      >
        <HugeiconsIcon icon={RankingIcon} strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        className="max-h-(--available-height) w-[min(24rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain"
      >
        <PopoverHeader>
          <PopoverTitle variant="strong" className="flex items-center">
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
  readyPlayerIds,
  dealerIndex,
  stagedCardCount,
  showTurnIndicator = true,
  onSendEmote,
  currentPlayerId,
  spectatorCount = 0,
  canSendEmote = true,
  social,
  onSendFriendRequest,
}: {
  players: PlayerSnapshot[];
  game: GameSnapshot | null;
  readyPlayerIds?: string[];
  dealerIndex?: number;
  stagedCardCount?: number;
  showTurnIndicator?: boolean;
  onSendEmote: (emoji: string) => void;
  currentPlayerId?: string;
  spectatorCount?: number;
  canSendEmote?: boolean;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
}) {
  return (
    <>
      <HeaderTools>
        <div className="flex w-full items-center gap-(--tool-gap)">
          <div className="round-info flex items-center gap-(--tool-gap) @max-[17rem]/toolbar:[&>.round-chip]:px-2.5 @max-[10rem]/toolbar:[&>.round-chip]:px-1.5">
            {game ? (
              <span
                className="round-chip inline-flex h-(--tool-size) items-center justify-center gap-1.5 rounded-full bg-card px-3.5 text-round font-extrabold text-brand shadow-tide [@media(width<=30rem)]:gap-1 [@media(width<=30rem)]:px-round [@media(width<=30rem)]:text-compact @max-[17rem]/toolbar:gap-1"
                aria-label={m.round() + " " + game.round}
              >
                <HugeiconsIcon
                  icon={Flag02Icon}
                  className="w-4.5 @max-[10rem]/toolbar:hidden"
                  aria-hidden="true"
                />
                <span className="@max-[17rem]/toolbar:hidden">{m.round()}</span> {game.round}
              </span>
            ) : null}
            <SpectatorCount count={spectatorCount} />
          </div>
          <div className="ml-auto flex items-center gap-(--tool-gap)">
            <SortHandButton />
            {canSendEmote ? <PlayerEmotePicker raised onSendEmote={onSendEmote} /> : null}
            {game ? <GameScoreboard game={game} players={players} /> : null}
          </div>
        </div>
      </HeaderTools>
      <PlayerStrip
        presentation="board"
        players={players}
        game={game}
        readyPlayerIds={readyPlayerIds}
        dealerIndex={dealerIndex}
        stagedCardCount={stagedCardCount}
        showHostBadges={false}
        showTurnIndicator={showTurnIndicator}
        currentPlayerId={currentPlayerId}
        social={social}
        onSendFriendRequest={onSendFriendRequest}
      />
    </>
  );
}
