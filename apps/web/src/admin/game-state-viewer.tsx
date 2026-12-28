import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import CodeIcon from "@hugeicons/core-free-icons/CodeIcon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
import GameController03Icon from "@hugeicons/core-free-icons/GameController03Icon";
import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "#/components/ui/toast";
import { GameCard } from "#/game/cards/game-card";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "#/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { ScrollArea, ScrollBar } from "#/components/ui/scroll-area";
import { Separator } from "#/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import {
  persistedGameStateSchema,
  type AdminBugReportDetail,
  type PersistedGameState,
} from "@compositions/protocol/http";
import { copyTextToClipboard } from "#/lib/clipboard";
import { m } from "#/paraglide/messages.js";
import { DetailItem } from "./detail-item";

const PHASE_LABELS = [
  m.admin_game_phase_lobby,
  m.admin_game_phase_in_progress,
  m.admin_game_phase_round_over,
  m.admin_game_phase_game_over,
] as const;

function phaseLabel(phase: number) {
  return PHASE_LABELS[phase]?.() ?? m.admin_game_phase_unknown();
}

function withOccurrenceKeys<T>(items: T[], identify: (item: T) => string) {
  const counts = new Map<string, number>();

  return items.map((item) => {
    const identity = identify(item);
    const occurrence = (counts.get(identity) ?? 0) + 1;
    counts.set(identity, occurrence);
    return { item, key: JSON.stringify([identity, occurrence]) };
  });
}

function cardIdentity(card: PersistedGameState["drawPile"][number]) {
  return JSON.stringify([card.rank ?? null, card.suit ?? null, card.isJoker ?? false]);
}

function compositionIdentity(composition: PersistedGameState["activeCompositions"][number]) {
  return JSON.stringify([composition.variant, composition.cards.map((card) => cardIdentity(card))]);
}

function StateMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
}) {
  return (
    <Item variant="muted" size="sm" className="min-w-0 flex-nowrap">
      <ItemMedia variant="icon" className="size-9">
        <HugeiconsIcon icon={icon} aria-hidden="true" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemDescription>{label}</ItemDescription>
        <ItemTitle className="wrap-anywhere">{value}</ItemTitle>
      </ItemContent>
    </Item>
  );
}

function CardCollection({
  title,
  cards,
  description,
  embedded,
}: {
  title: string;
  cards: PersistedGameState["drawPile"];
  description?: string;
  embedded?: boolean;
}) {
  return (
    <Card
      variant={embedded ? "flat" : "inset"}
      size={embedded ? "default" : "sm"}
      className="w-full max-w-full min-w-0"
    >
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        <CardAction>
          <Badge variant="outline">{cards.length}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="min-w-0">
        {cards.length > 0 ? (
          <div className="flex w-full max-w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain rounded-2xl bg-muted p-3">
            {withOccurrenceKeys(cards, cardIdentity).map(({ item: card, key }) => (
              <GameCard key={key} card={card} size="compact" />
            ))}
          </div>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{m.admin_no_cards()}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  );
}

function VisualGameState({ state }: { state: PersistedGameState }) {
  const activePlayer = state.players[state.turn.playerIndex];
  const topDiscard = state.discardPile[0];

  return (
    <div className="flex w-full max-w-full min-w-0 flex-col gap-4">
      <ItemGroup className="grid min-w-0 sm:grid-cols-2 xl:grid-cols-4">
        <StateMetric
          label={m.admin_game_phase()}
          value={phaseLabel(state.phase)}
          icon={GameController03Icon}
        />
        <StateMetric
          label={m.admin_round_turn()}
          value={`${state.round} · ${state.turn.number}`}
          icon={RefreshIcon}
        />
        <StateMetric
          label={m.admin_active_player()}
          value={activePlayer?.id ?? m.admin_unknown_player()}
          icon={UserIcon}
        />
        <StateMetric
          label={m.admin_draw_pile()}
          value={state.drawPile.length}
          icon={Layers01Icon}
        />
      </ItemGroup>

      <Card variant="inset" className="min-w-0">
        <CardHeader>
          <CardTitle>{m.admin_table_compositions()}</CardTitle>
          <CardDescription>
            {m.admin_table_compositions_description({
              count: state.activeCompositions.length,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex min-w-0 flex-col gap-3">
            {state.activeCompositions.length > 0 ? (
              withOccurrenceKeys(state.activeCompositions, compositionIdentity).map(
                ({ item: composition, key }, index) => (
                  <CardCollection
                    embedded
                    key={key}
                    title={`${m.admin_composition()} ${index + 1}`}
                    description={composition.variant}
                    cards={composition.cards}
                  />
                ),
              )
            ) : (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>{m.admin_no_compositions()}</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        {state.players.map((player, index) => (
          <Card key={player.id} size="sm" variant="inset" className="min-w-0">
            <CardHeader>
              <CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <span>{player.id}</span>
                  {index === state.turn.playerIndex ? <Badge>{m.admin_active()}</Badge> : null}
                  {player.forfeited ? <Badge variant="destructive">{m.forfeit()}</Badge> : null}
                </div>
              </CardTitle>
              <CardDescription>
                {m.admin_player_points({
                  total: player.totalPoints,
                  gained: player.pointsGained,
                })}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex w-full max-w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-1">
                {withOccurrenceKeys(player.hand, cardIdentity).map(({ item: card, key }) => (
                  <GameCard key={key} card={card} size="compact" />
                ))}
              </div>
            </CardContent>
            <CardFooter>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {player.hasOpened ? m.admin_opened() : m.admin_not_opened()}
                </Badge>
                <Badge variant="secondary">
                  {m.admin_card_count({ count: player.hand.length })}
                </Badge>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <CardCollection
          title={m.admin_discard_pile()}
          cards={state.discardPile}
          description={topDiscard ? m.admin_top_card_visible() : m.admin_no_discard_card()}
        />
        <Card size="sm" variant="inset" className="min-w-0">
          <CardHeader>
            <CardTitle>{m.admin_state_flags()}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex min-w-0 flex-wrap gap-2">
                <Badge variant={state.turn.hasDrawn ? "default" : "outline"}>
                  {state.turn.hasDrawn ? m.admin_has_drawn() : m.admin_has_not_drawn()}
                </Badge>
                <Badge variant={state.turn.mustUseDiscardDraw ? "destructive" : "secondary"}>
                  {state.turn.mustUseDiscardDraw ? m.admin_must_use_discard() : m.admin_free_play()}
                </Badge>
                <Badge variant="outline">
                  {state.gameMode === "quick" ? m.quick_game() : m.ranked_full()}
                </Badge>
              </div>
              <Separator />
              <ItemGroup>
                <DetailItem label={m.admin_snapshot_version()} value={state.version} />
                <DetailItem label={m.admin_dealer_index()} value={state.dealerIndex} />
                <DetailItem label={m.admin_round_winner_index()} value={state.roundWinnerIndex} />
              </ItemGroup>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function GameStateViewer({ report }: { report: AdminBugReportDetail }) {
  const parsedState = persistedGameStateSchema.safeParse(report.gameState);
  const json = JSON.stringify(report.gameState, null, 2);

  async function copyJson() {
    try {
      await copyTextToClipboard(json);
      toast.success(m.admin_json_copied());
    } catch {
      toast.error(m.admin_json_copy_error());
    }
  }

  return (
    <Tabs defaultValue="visual" className="min-h-0 max-w-full min-w-0">
      <TabsList variant="wrap" className="max-w-full">
        <TabsTrigger value="visual">
          <HugeiconsIcon icon={EyeIcon} data-icon="inline-start" />
          {m.admin_visual_state()}
        </TabsTrigger>
        <TabsTrigger value="json">
          <HugeiconsIcon icon={CodeIcon} data-icon="inline-start" />
          {m.admin_raw_json()}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="visual" className="min-w-0">
        {parsedState.success ? (
          <VisualGameState state={parsedState.data} />
        ) : (
          <Alert variant="destructive">
            <HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />
            <AlertTitle>{m.admin_state_unreadable()}</AlertTitle>
            <AlertDescription>{m.admin_state_unreadable_description()}</AlertDescription>
          </Alert>
        )}
      </TabsContent>
      <TabsContent value="json" className="min-w-0">
        <Card size="sm" variant="inset" className="min-w-0">
          <CardHeader>
            <CardTitle>{m.admin_raw_json()}</CardTitle>
            <CardDescription>application/json</CardDescription>
            <CardAction>
              <Button type="button" variant="outline" size="sm" onClick={() => void copyJson()}>
                <HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" />
                {m.admin_copy_json()}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-96 max-w-full min-w-0">
              <pre className="min-w-max p-4 font-mono text-xs/5">{json}</pre>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
