import { type CSSProperties, type Dispatch, type SetStateAction, useState } from "react";
import { closestCenter, DndContext, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  ArrangeIcon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  Cards02Icon,
  DragDropVerticalIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion } from "motion/react";
import {
  type DealingChoiceRequest,
  type PendingDealChoiceSnapshot,
  type PlayerSnapshot,
} from "@compositions/protocol";
import { FACE_DOWN_CARD } from "#/components/game/card";
import { GameCard } from "#/components/game/game-card";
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { Slider } from "#/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { cn } from "#/lib/utils";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { m } from "#/paraglide/messages.js";

const GAME_DECK_CARD_COUNT = 108;
const DECK_VISUAL_CARD_COUNT = 18;
const DECK_STACK_BASE_BOTTOM = 18;
const DECK_CARD_VERTICAL_OFFSET = 2;

type DealMode = "round_robin" | "tap";
type DealStep = "cut" | "deal";

const restrictTapOrderDrag: Modifier = ({ activeNodeRect, containerNodeRect, transform }) => {
  if (!activeNodeRect || !containerNodeRect) {
    return { ...transform, x: 0 };
  }

  const minY = containerNodeRect.top - activeNodeRect.top;
  const maxY = containerNodeRect.bottom - activeNodeRect.bottom;

  return {
    ...transform,
    x: 0,
    y: Math.min(Math.max(transform.y, minY), maxY),
  };
};

export type DealChoiceState = {
  pendingDealChoice: PendingDealChoiceSnapshot | null;
  dealChooserName: string | null;
  isDealChooser: boolean;
};

type DealChoicePanelProps = {
  players: PlayerSnapshot[];
  dealChoice: DealChoiceState;
  onChooseDealing: (choice: DealingChoiceRequest) => void;
};

type DealChoiceContentProps = Omit<DealChoicePanelProps, "dealChoice"> &
  DealChoiceState & { pendingDealChoice: PendingDealChoiceSnapshot };

function defaultTapOrder(players: PlayerSnapshot[], pendingDealChoice: PendingDealChoiceSnapshot) {
  const activeIndexes = players.flatMap((player, index) => (player.forfeited ? [] : [index]));
  const dealerPosition = activeIndexes.indexOf(pendingDealChoice.dealerIndex);
  if (dealerPosition < 0) {
    return activeIndexes;
  }
  return activeIndexes.map(
    (_, offset) => activeIndexes[(dealerPosition + offset + 1) % activeIndexes.length]!,
  );
}

function dealPlayerId(playerIndex: number) {
  return `deal-player-${playerIndex}`;
}

function playerIndexFromDealId(id: string) {
  return Number(id.replace("deal-player-", ""));
}

function clampCutSize(rawCutSize: string, maxCutSize: number) {
  const parsed = Number.parseInt(rawCutSize, 10);

  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.min(Math.max(parsed, 0), maxCutSize);
}

export function deckVisualizationLayerCounts(cutSize: number) {
  const normalizedCutSize = Math.min(Math.max(cutSize, 0), GAME_DECK_CARD_COUNT);

  if (normalizedCutSize === 0) {
    return { lifted: 0, remaining: DECK_VISUAL_CARD_COUNT };
  }

  const lifted = Math.max(
    1,
    Math.round((normalizedCutSize / GAME_DECK_CARD_COUNT) * DECK_VISUAL_CARD_COUNT),
  );

  return { lifted, remaining: DECK_VISUAL_CARD_COUNT - lifted };
}

function DeckCutVisualization({
  clampedCutSize,
  prefersReducedMotion,
}: {
  clampedCutSize: number;
  prefersReducedMotion: boolean;
}) {
  const visualLayers = deckVisualizationLayerCounts(clampedCutSize);
  const remainingCardCount = GAME_DECK_CARD_COUNT - clampedCutSize;
  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, duration: 0.26, bounce: 0.04 };

  return (
    <div
      className="relative mx-auto h-32 w-full max-w-sm overflow-hidden transform-3d perspective-[480px]"
      aria-hidden="true"
    >
      <motion.div
        initial={false}
        animate={{
          opacity: clampedCutSize > 0 ? 0.48 : 0,
          transform: `translate3d(-50%, 0, 0) scaleX(${0.78 + (clampedCutSize / GAME_DECK_CARD_COUNT) * 0.22})`,
        }}
        transition={transition}
        className="absolute bottom-3 left-[28%] h-2.5 w-20 rounded-full bg-black/45 blur-md"
        data-deck-pile="lifted"
        data-card-count={clampedCutSize}
      />
      <motion.div
        initial={false}
        animate={{
          opacity: 0.48,
          transform: `translate3d(-50%, 0, 0) scaleX(${0.78 + (remainingCardCount / GAME_DECK_CARD_COUNT) * 0.22})`,
        }}
        transition={transition}
        className="absolute bottom-3 left-[72%] h-2.5 w-20 rounded-full bg-black/45 blur-md"
        data-deck-pile="remaining"
        data-card-count={remainingCardCount}
      />

      {Array.from({ length: DECK_VISUAL_CARD_COUNT }, (_, index) => {
        const firstLiftedIndex = visualLayers.remaining;
        const isLifted = index >= firstLiftedIndex;
        const stackIndex = isLifted ? index - firstLiftedIndex : index;
        const stackSize = isLifted ? visualLayers.lifted : visualLayers.remaining;
        const isTopCard = stackIndex === stackSize - 1;
        const rotation = isLifted ? -2.5 : 2.5;

        return (
          <motion.div
            key={index}
            initial={false}
            animate={{
              bottom: DECK_STACK_BASE_BOTTOM + stackIndex * DECK_CARD_VERTICAL_OFFSET,
              left: isLifted ? "28%" : "72%",
              transform: `translate3d(-50%, 0, ${stackIndex * 0.3}px) rotateX(62deg) rotateZ(${rotation}deg)`,
            }}
            transition={transition}
            className="pointer-events-none absolute h-24 w-17 origin-bottom transform-3d"
            data-deck-card-pile={isLifted ? "lifted" : "remaining"}
          >
            <GameCard
              card={FACE_DOWN_CARD}
              faceDown
              size="default"
              className={cn(
                "size-full",
                isTopCard ? "shadow-lg ring-1 ring-foreground/5" : "shadow-none",
              )}
            />
          </motion.div>
        );
      })}
    </div>
  );
}

function SortableDealOrderPlayer({
  player,
  playerIndex,
  position,
}: {
  player: PlayerSnapshot;
  playerIndex: number;
  position: number;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: dealPlayerId(playerIndex),
  });
  return (
    <div
      ref={setNodeRef}
      style={
        {
          "--drag-transform": transform
            ? `translate3d(0, ${Math.round(transform.y)}px, 0)`
            : undefined,
          "--drag-transition": transition,
        } as CSSProperties
      }
      className={cn(
        "min-w-0 cursor-grab touch-none active:cursor-grabbing",
        transform && "transform-(--drag-transform)",
        transition && "drag-transition",
        isDragging && "opacity-60",
      )}
      {...attributes}
      {...listeners}
    >
      <Item variant="outline" size="sm">
        <ItemMedia>
          <Badge variant="secondary">{position + 1}</Badge>
        </ItemMedia>
        <ItemContent>
          <ItemTitle>{player.name}</ItemTitle>
          <ItemDescription>{m.seat_number({ number: player.seat + 1 })}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <HugeiconsIcon icon={DragDropVerticalIcon} strokeWidth={2} />
        </ItemActions>
      </Item>
    </div>
  );
}

function DeckCutFieldGroup({
  clampedCutSize,
  maxCutSize,
  prefersReducedMotion,
  setCutSize,
}: {
  clampedCutSize: number;
  maxCutSize: number;
  prefersReducedMotion: boolean;
  setCutSize: Dispatch<SetStateAction<string>>;
}) {
  return (
    <FieldGroup>
      <Item variant="muted">
        <ItemMedia variant="icon">
          <HugeiconsIcon icon={Cards02Icon} strokeWidth={2} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>{m.cut_deck()}</ItemTitle>
          <FieldDescription>{m.cut_deck_description()}</FieldDescription>
        </ItemContent>
        <ItemFooter>
          <div className="w-full">
            <DeckCutVisualization
              clampedCutSize={clampedCutSize}
              prefersReducedMotion={prefersReducedMotion}
            />
            <div className="mx-auto grid w-full max-w-sm grid-cols-2 gap-6">
              <div className="flex justify-center">
                <Badge variant="secondary">{m.lifted_cards({ count: clampedCutSize })}</Badge>
              </div>
              <div className="flex justify-center">
                <Badge variant="secondary">
                  {m.deck_cards({ count: GAME_DECK_CARD_COUNT - clampedCutSize })}
                </Badge>
              </div>
            </div>
          </div>
        </ItemFooter>
      </Item>

      <Field>
        <FieldLabel id="cut-size-label" htmlFor="cut-size" className="sr-only">
          {m.cut_size()}
        </FieldLabel>
        <Slider
          id="cut-size"
          min={0}
          max={maxCutSize}
          step={1}
          thumbAriaLabelledBy="cut-size-label"
          value={[clampedCutSize]}
          onValueChange={(value) => {
            const nextCutSize = Array.isArray(value) ? value[0] : value;
            setCutSize(String(nextCutSize ?? 0));
          }}
        />
        <FieldDescription className="flex justify-between">
          <span>0</span>
          <span>{m.cards_maximum({ count: maxCutSize })}</span>
        </FieldDescription>
      </Field>
    </FieldGroup>
  );
}

function DealModeFieldGroup({
  players,
  dealMode,
  tapOrder,
  setDealMode,
  onTapOrderDragEnd,
}: {
  players: PlayerSnapshot[];
  dealMode: DealMode;
  tapOrder: number[];
  setDealMode: Dispatch<SetStateAction<DealMode>>;
  onTapOrderDragEnd: (event: DragEndEvent) => void;
}) {
  return (
    <FieldGroup>
      <FieldSet>
        <FieldLegend variant="label">{m.dealing_style()}</FieldLegend>
        <ToggleGroup
          deselectable={false}
          value={[dealMode]}
          onValueChange={(value) => {
            const nextMode = value[0];
            if (nextMode === "round_robin" || nextMode === "tap") {
              setDealMode(nextMode);
            }
          }}
          variant="outline"
          spacing={2}
          className="w-full flex-wrap"
        >
          <ToggleGroupItem value="round_robin" className="min-w-max flex-1">
            <HugeiconsIcon icon={Cards02Icon} strokeWidth={2} />
            {m.round_robin()}
          </ToggleGroupItem>
          <ToggleGroupItem value="tap" className="min-w-max flex-1">
            <HugeiconsIcon icon={ArrangeIcon} strokeWidth={2} />
            {m.tap_order()}
          </ToggleGroupItem>
        </ToggleGroup>
        <FieldDescription>
          {dealMode === "round_robin" ? m.round_robin_description() : m.tap_order_description()}
        </FieldDescription>
      </FieldSet>

      {dealMode === "tap" ? (
        <FieldSet>
          <FieldLegend variant="label">{m.player_order()}</FieldLegend>
          <DndContext
            autoScroll={false}
            collisionDetection={closestCenter}
            modifiers={[restrictTapOrderDrag]}
            onDragEnd={onTapOrderDragEnd}
          >
            <SortableContext
              items={tapOrder.map(dealPlayerId)}
              strategy={verticalListSortingStrategy}
            >
              <ItemGroup className="max-h-56 overflow-y-auto">
                {tapOrder.map((playerIndex, position) => {
                  const player = players[playerIndex];
                  return player ? (
                    <SortableDealOrderPlayer
                      key={player.playerId}
                      player={player}
                      playerIndex={playerIndex}
                      position={position}
                    />
                  ) : null;
                })}
              </ItemGroup>
            </SortableContext>
          </DndContext>
        </FieldSet>
      ) : null}
    </FieldGroup>
  );
}

export function DealChoicePanel({ players, dealChoice, onChooseDealing }: DealChoicePanelProps) {
  const { pendingDealChoice } = dealChoice;
  if (!pendingDealChoice) return null;

  const key = [
    pendingDealChoice.dealerIndex,
    pendingDealChoice.chooserIndex,
    players.map((player) => `${player.playerId}:${Boolean(player.forfeited)}`).join(","),
  ].join(":");

  return (
    <DealChoicePanelContent
      key={key}
      {...dealChoice}
      pendingDealChoice={pendingDealChoice}
      players={players}
      onChooseDealing={onChooseDealing}
    />
  );
}

function DealChoicePanelContent({
  players,
  pendingDealChoice,
  dealChooserName,
  isDealChooser,
  onChooseDealing,
}: DealChoiceContentProps) {
  const [dealStep, setDealStep] = useState<DealStep>("cut");
  const [dealMode, setDealMode] = useState<DealMode>("round_robin");
  const [cutSize, setCutSize] = useState("0");
  const [tapOrder, setTapOrder] = useState<number[]>(() =>
    defaultTapOrder(players, pendingDealChoice),
  );
  const activePlayerCount = players.filter((player) => !player.forfeited).length;
  const maxCutSize = Math.max(0, GAME_DECK_CARD_COUNT - activePlayerCount * 12);
  const clampedCutSize = clampCutSize(cutSize, maxCutSize);
  const prefersReducedMotion = useShouldReduceMotion();
  const dealerName = players[pendingDealChoice.dealerIndex]?.name ?? null;
  function handleTapOrderDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const activeIndex = playerIndexFromDealId(String(active.id));
    const overIndex = playerIndexFromDealId(String(over.id));
    const oldIndex = tapOrder.indexOf(activeIndex);
    const newIndex = tapOrder.indexOf(overIndex);

    if (oldIndex < 0 || newIndex < 0) {
      return;
    }

    setTapOrder((currentOrder) => arrayMove(currentOrder, oldIndex, newIndex));
  }

  function handleChooseDealing() {
    if (dealMode === "tap") {
      onChooseDealing({
        dealType: "tap",
        cutSize: clampedCutSize,
        order: tapOrder,
      });
      return;
    }

    onChooseDealing({
      dealType: "round_robin",
      cutSize: clampedCutSize,
    });
  }

  return (
    <Card size="sm" className="w-full">
      <CardHeader>
        <CardTitle>{m.prepare_deal()}</CardTitle>
        <CardDescription>
          {dealerName ? m.dealer_named({ name: dealerName }) : m.dealer_selected()}
        </CardDescription>
        <CardAction>
          <Badge variant={isDealChooser ? "secondary" : "outline"}>
            {isDealChooser
              ? m.step_of_total({ step: dealStep === "cut" ? 1 : 2, total: 2 })
              : m.waiting()}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        {isDealChooser ? (
          dealStep === "cut" ? (
            <DeckCutFieldGroup
              clampedCutSize={clampedCutSize}
              maxCutSize={maxCutSize}
              prefersReducedMotion={prefersReducedMotion}
              setCutSize={setCutSize}
            />
          ) : (
            <DealModeFieldGroup
              players={players}
              dealMode={dealMode}
              tapOrder={tapOrder}
              setDealMode={setDealMode}
              onTapOrderDragEnd={handleTapOrderDragEnd}
            />
          )
        ) : (
          <Item variant="muted">
            <ItemMedia variant="icon">
              <HugeiconsIcon icon={Cards02Icon} strokeWidth={2} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                {m.waiting_for_deal_chooser({
                  name: dealChooserName ?? m.deal_chooser_fallback(),
                })}
              </ItemTitle>
              <ItemDescription>{m.choosing_deal()}</ItemDescription>
            </ItemContent>
          </Item>
        )}
      </CardContent>

      {isDealChooser ? (
        <CardFooter>
          {dealStep === "deal" ? (
            <Button
              type="button"
              variant="outline"
              className="mr-2"
              onClick={() => setDealStep("cut")}
            >
              <HugeiconsIcon icon={ArrowLeft02Icon} strokeWidth={2} data-icon="inline-start" />
              {m.back()}
            </Button>
          ) : null}
          <Button
            type="button"
            className="flex-1"
            onClick={() => {
              if (dealStep === "cut") {
                setDealStep("deal");
                return;
              }
              handleChooseDealing();
            }}
          >
            {dealStep === "cut" ? m.continue() : m.start_round()}
            {dealStep === "cut" ? (
              <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} data-icon="inline-end" />
            ) : null}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
