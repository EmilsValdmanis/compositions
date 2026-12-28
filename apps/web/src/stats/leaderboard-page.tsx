import { visibleLeaderboard } from "./leaderboard-pages";
import { formatPlaytime } from "#/lib/format-playtime";
import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import ChampionIcon from "@hugeicons/core-free-icons/ChampionIcon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import GameController03Icon from "@hugeicons/core-free-icons/GameController03Icon";
import Globe02Icon from "@hugeicons/core-free-icons/Globe02Icon";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import Refresh01Icon from "@hugeicons/core-free-icons/Refresh01Icon";
import RepeatIcon from "@hugeicons/core-free-icons/RepeatIcon";
import Target01Icon from "@hugeicons/core-free-icons/Target01Icon";
import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { createVirtualizer, type Virtualizer } from "@ui-sdk/core";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty";
import { Spinner } from "#/components/ui/spinner";
import { Separator } from "#/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { ToggleGroupItem } from "#/components/ui/toggle-group";
import { RecordFilter, RecordHeader, RecordPage } from "./record-layout";
import { H1, P } from "#/components/typography";
import {
  DEFAULT_LEADERBOARD_METRIC,
  leaderboardMetricSchema,
  leaderboardScopeSchema,
  type LeaderboardMetric,
  type LeaderboardPlayer,
  type LeaderboardScope,
} from "@compositions/protocol/http";
import { initialLeaderboardScope } from "./queries";
import { leaderboardInfiniteOptions } from "#/lib/leaderboard";
import { getUserInitials } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { getLocale, type Locale } from "#/paraglide/runtime.js";

const NUMBER_FORMATTERS: Record<Locale, Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en"),
  lv: new Intl.NumberFormat("lv"),
};

const headerHeight = 48;

const metricPresentation = {
  elo: { label: m.elo_rating, icon: RankingIcon },
  wins: { label: m.wins, icon: ChampionIcon },
  games: { label: m.games_label, icon: GameController03Icon },
  playtime: { label: m.playtime_label, icon: Clock01Icon },
  rounds: { label: m.round_wins_label, icon: RepeatIcon },
  points: { label: m.points_inflicted, icon: Target01Icon },
} satisfies Record<LeaderboardMetric, { label: () => string; icon: typeof RankingIcon }>;

const tierLabels = new Map<string, () => string>([
  ["bronze", m.elo_bronze],
  ["silver", m.elo_silver],
  ["gold", m.elo_gold],
  ["platinum", m.elo_platinum],
  ["diamond", m.elo_diamond],
  ["master", m.elo_master],
  ["grandmaster", m.elo_grandmaster],
]);

function formatNumber(value: number) {
  return NUMBER_FORMATTERS[getLocale()].format(value);
}

function formatScore(metric: LeaderboardMetric, score: number) {
  return metric === "playtime" ? formatPlaytime(score) : formatNumber(score);
}

function RatingScore({ player, metric }: { player: LeaderboardPlayer; metric: LeaderboardMetric }) {
  if (metric !== "elo") return formatScore(metric, player.score);
  return (
    <span className="inline-flex flex-col-reverse items-end justify-end gap-0.75 @stats:flex-row @stats:items-center @stats:gap-3">
      {player.tier ? (
        <Badge variant="tier">{tierLabels.get(player.tier)?.() ?? player.tier}</Badge>
      ) : null}
      <span>{formatScore(metric, player.score)}</span>
    </span>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <Badge variant="rank" data-rank={rank}>
      {rank}
    </Badge>
  );
}

function PlayerIdentity({ player }: { player: LeaderboardPlayer }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar size="sm" className="shrink-0 @max-[25rem]:hidden">
        {player.imageUrl ? <AvatarImage src={player.imageUrl} alt="" /> : null}
        <AvatarFallback>{getUserInitials(player.name)}</AvatarFallback>
      </Avatar>
      <Link
        to="/players/$playerId"
        params={{ playerId: player.playerId }}
        className="min-w-0 truncate py-2 font-bold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {player.name}
      </Link>
    </div>
  );
}

function LeaderboardSpacer({ height }: { height: number }) {
  if (height <= 0) return null;
  return (
    <tr aria-hidden="true">
      <td
        colSpan={3}
        className="h-(--spacer) p-0"
        style={{ "--spacer": String(height) + "px" } as React.CSSProperties}
      />
    </tr>
  );
}

function LeaderboardHeader({ metric }: { metric: LeaderboardMetric }) {
  return (
    <TableHeader className="sticky top-0 z-20">
      <TableRow>
        <TableHead className="text-center">
          <span aria-hidden="true">#</span>
          <span className="sr-only">{m.rank()}</span>
        </TableHead>
        <TableHead>{m.player()}</TableHead>
        <TableHead className="text-right">{metricPresentation[metric].label()}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PlayerCells({ player, metric }: { player: LeaderboardPlayer; metric: LeaderboardMetric }) {
  return (
    <>
      <TableCell className="text-center">
        <RankBadge rank={player.rank} />
      </TableCell>
      <TableCell className="max-w-0">
        <PlayerIdentity player={player} />
      </TableCell>
      <TableCell variant="score">
        <RatingScore player={player} metric={metric} />
      </TableCell>
    </>
  );
}

function LeaderboardTableRow({
  player,
  isCurrent,
  metric,
  list,
  index,
}: {
  player: LeaderboardPlayer;
  isCurrent: boolean;
  metric: LeaderboardMetric;
  list: Virtualizer;
  index: number;
}) {
  const measureRow = useCallback(
    (node: HTMLTableRowElement | null) => list.measure(index, node),
    [index, list],
  );
  return (
    <TableRow ref={measureRow} aria-current={isCurrent ? "true" : undefined}>
      <PlayerCells player={player} metric={metric} />
    </TableRow>
  );
}

function LeaderboardTable({
  players,
  placement,
  metric,
  playerId,
  scope,
  onLoadMore,
}: {
  players: LeaderboardPlayer[];
  placement: LeaderboardPlayer | null;
  metric: LeaderboardMetric;
  playerId: string;
  scope: LeaderboardScope;
  onLoadMore?: () => void;
}) {
  const source = useRef(players);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [list] = useState(() =>
    createVirtualizer({
      count: () => source.current.length,
      key: (index) => source.current[index]!.playerId,
      estimate: () => 57,
      overscan: 10,
      scrollMargin: headerHeight,
    }),
  );
  const connect = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      if (element) return list.connect(element);
    },
    [list],
  );
  const [range, setRange] = useState(() => ({ rows: list.items(), height: list.size(), players }));

  useLayoutEffect(() => {
    if (source.current !== players) {
      source.current = players;
      list.refresh();
    }
    // A new page can increase the total height without changing the visible rows.
    function sync() {
      const rows = list.items();
      const height = list.size();
      setRange((last) =>
        last.rows === rows && last.height === height && last.players === players
          ? last
          : { rows, height, players },
      );
    }
    sync();
    return list.subscribe(sync);
  }, [list, players]);

  const { rows: virtualRows, height } = range;
  const firstVirtualRow = virtualRows[0];
  const lastVirtualRow = virtualRows.at(-1);
  const topPadding = firstVirtualRow?.start ?? 0;
  const bottomPadding = lastVirtualRow
    ? Math.max(0, height - lastVirtualRow.start - lastVirtualRow.size)
    : 0;
  const isPlacementMounted =
    placement !== null && virtualRows.some((row) => row.key === placement.playerId);
  const [outsideViewport, setOutsideViewport] = useState(false);

  // Overscan mounts the viewer before their row reaches the visible part of the table.
  useLayoutEffect(() => {
    const root = scroller.current;
    if (!isPlacementMounted || !root || typeof IntersectionObserver === "undefined") return;
    const row = root.querySelector("tbody tr[aria-current]");
    if (!row) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry) setOutsideViewport(!entry.isIntersecting);
      },
      { root, rootMargin: `-${headerHeight}px 0px 0px` },
    );
    observer.observe(row);
    return () => observer.disconnect();
  }, [isPlacementMounted]);

  const nearEnd = lastVirtualRow !== undefined && lastVirtualRow.index >= players.length - 8;
  useEffect(() => {
    if (nearEnd) onLoadMore?.();
  }, [nearEnd, onLoadMore]);

  return (
    <Table
      containerRef={connect}
      variant="ranking"
      containerClassName="max-h-[min(62dvh,42rem)] min-h-0 touch-auto overflow-auto"
      aria-label={`${m.leaderboard()}: ${scope === "friends" ? m.friends() : m.global()}, ${metricPresentation[metric].label()}`}
    >
      <colgroup>
        <col className="w-14 sm:w-20 @max-stats:w-13 @max-[25rem]:w-11.5" />
        <col />
        <col className="w-36 sm:w-64 @max-stats:w-[33%]" />
      </colgroup>
      <LeaderboardHeader metric={metric} />
      <TableBody>
        <LeaderboardSpacer height={topPadding} />
        {virtualRows.map((virtualRow) => {
          const player = range.players[virtualRow.index]!;
          return (
            <LeaderboardTableRow
              key={virtualRow.key}
              player={player}
              isCurrent={player.playerId === playerId}
              metric={metric}
              list={list}
              index={virtualRow.index}
            />
          );
        })}
        <LeaderboardSpacer height={bottomPadding} />
      </TableBody>
      {placement && (!isPlacementMounted || outsideViewport) ? (
        <TableFooter highlighted className="sticky bottom-0 z-20">
          <TableRow aria-label={m.your_placement()}>
            <PlayerCells player={placement} metric={metric} />
          </TableRow>
        </TableFooter>
      ) : null}
    </Table>
  );
}

export function LeaderboardPage({
  playerId,
  isGuest = false,
}: {
  playerId: string;
  isGuest?: boolean;
}) {
  const [metric, setMetric] = useState<LeaderboardMetric>(DEFAULT_LEADERBOARD_METRIC);
  const [scope, setScope] = useState<LeaderboardScope>(initialLeaderboardScope(isGuest));
  // react-doctor-disable-next-line react-hooks-js/no-event-handler, react-doctor/no-event-handler
  const queryOptions = leaderboardInfiniteOptions(playerId, metric, scope);
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetchNextPageError,
    isFetching,
    isFetchingNextPage,
    isPending,
    refetch,
  } = useInfiniteQuery(queryOptions);
  // Keep the row measurements stable while query status changes.
  // react-doctor-disable-next-line react-hooks-js/react-compiler-no-manual-memoization, react-doctor/react-compiler-no-manual-memoization
  const { players, placement, resetIndex } = useMemo(
    () => visibleLeaderboard(data?.pages ?? []),
    [data],
  );

  const loadMore = useCallback(() => {
    void fetchNextPage({ cancelRefetch: false });
  }, [fetchNextPage]);

  function handleMetricChange(value: string | null) {
    const parsed = leaderboardMetricSchema.safeParse(value);
    if (!parsed.success) return;
    setMetric(parsed.data);
  }

  function handleScopeChange(value: string[]) {
    const parsed = leaderboardScopeSchema.safeParse(value[0]);
    if (!parsed.success) return;
    setScope(parsed.data);
  }

  return (
    <RecordPage className="max-h-full min-h-120">
      <RecordHeader>
        <div className="flex max-w-full min-w-0 items-center gap-3">
          <img className="@max-stats:size-9" src="/tide/trophy.svg" width="50" height="50" alt="" />
          <H1 size="fluid">{m.leaderboard()}</H1>
        </div>
        {!isGuest ? (
          <RecordFilter
            value={[scope]}
            onValueChange={handleScopeChange}
            aria-label={m.leaderboard_scope()}
          >
            <ToggleGroupItem value="friends">
              <HugeiconsIcon icon={UserGroupIcon} data-icon="inline-start" />
              {m.friends()}
            </ToggleGroupItem>
            <ToggleGroupItem value="global">
              <HugeiconsIcon icon={Globe02Icon} data-icon="inline-start" />
              {m.global()}
            </ToggleGroupItem>
          </RecordFilter>
        ) : null}
      </RecordHeader>

      <Card size="table" className="min-h-0 flex-initial">
        <Tabs className="min-h-0" value={metric} onValueChange={handleMetricChange}>
          <div className="px-3.5 @max-stats:px-2.5">
            <TabsList variant="grid" aria-label={m.leaderboard_statistic()}>
              {leaderboardMetricSchema.options.map((item) => (
                <TabsTrigger key={item} value={item}>
                  <HugeiconsIcon icon={metricPresentation[item].icon} data-icon="inline-start" />
                  {metricPresentation[item].label()}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {isPending ? (
            <CardContent className="flex items-center justify-center">
              <Spinner className="mr-3 size-5" />
              <P size="sm" className="text-muted-foreground">
                {m.loading_leaderboard()}
              </P>
            </CardContent>
          ) : isError && players.length === 0 ? (
            <CardContent className="flex items-center justify-center">
              <Empty className="max-w-md">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>{m.leaderboard_error_title()}</EmptyTitle>
                  <EmptyDescription>{m.leaderboard_error_description()}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button size="sm" onClick={() => void refetch()}>
                    <HugeiconsIcon icon={Refresh01Icon} data-icon="inline-start" />
                    {m.try_again()}
                  </Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          ) : players.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={RankingIcon} />
                </EmptyMedia>
                <EmptyTitle>
                  {scope === "friends"
                    ? m.friends_leaderboard_empty_title()
                    : m.leaderboard_empty_title()}
                </EmptyTitle>
                <EmptyDescription>
                  {scope === "friends"
                    ? m.friends_leaderboard_empty_description()
                    : m.leaderboard_empty_description()}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <LeaderboardTable
                key={`${scope}:${metric}:${resetIndex}`}
                metric={metric}
                scope={scope}
                playerId={playerId}
                players={players}
                placement={placement}
                onLoadMore={
                  hasNextPage && !isFetching && !isFetchNextPageError ? loadMore : undefined
                }
              />

              {isFetchingNextPage || isFetchNextPageError || hasNextPage ? (
                <>
                  <Separator />
                  <div className="flex min-h-10 items-center justify-center px-4 py-2 text-xs text-muted-foreground">
                    {isFetchingNextPage ? (
                      <span className="flex items-center gap-2">
                        <Spinner className="size-3" />
                        {m.loading_more_players()}
                      </span>
                    ) : isFetchNextPageError ? (
                      <Button variant="ghost" size="xs" onClick={loadMore}>
                        <HugeiconsIcon icon={Refresh01Icon} data-icon="inline-start" />
                        {m.retry_loading_players()}
                      </Button>
                    ) : (
                      m.scroll_for_more_players()
                    )}
                  </div>
                </>
              ) : null}
            </>
          )}
        </Tabs>
      </Card>
    </RecordPage>
  );
}
