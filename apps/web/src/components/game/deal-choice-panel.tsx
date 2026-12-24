import { type CSSProperties, type Dispatch, type SetStateAction, useId, useState } from "react";
import { createChange, createReorder, definePrimitive, type ReorderDraft } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import ArrangeIcon from "@hugeicons/core-free-icons/ArrangeIcon";
import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import DragDropVerticalIcon from "@hugeicons/core-free-icons/DragDropVerticalIcon";
import { HugeiconsIcon } from "@hugeicons/react";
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
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { Slider } from "#/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { m } from "#/paraglide/messages.js";

const GAME_DECK_CARD_COUNT = 108;
const DECK_VISUAL_CARD_COUNT = 18;

type DealMode = "round_robin" | "tap";
type DealStep = "cut" | "deal";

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

function DeckCutVisualization({ clampedCutSize }: { clampedCutSize: number }) {
  const visualLayers = deckVisualizationLayerCounts(clampedCutSize);
  return (
    <div className="cut-preview" aria-hidden="true">
      <div data-deck-pile="lifted" data-card-count={clampedCutSize} />
      <div data-deck-pile="remaining" data-card-count={GAME_DECK_CARD_COUNT - clampedCutSize} />
      {Array.from({ length: DECK_VISUAL_CARD_COUNT }, (_, index) => {
        const isLifted = index >= visualLayers.remaining;
        const stackIndex = isLifted ? index - visualLayers.remaining : index;
        const stackSize = isLifted ? visualLayers.lifted : visualLayers.remaining;
        return (
          <div
            key={index}
            className="cut-layer"
            data-deck-card-pile={isLifted ? "lifted" : "remaining"}
            style={{ "--layer": stackIndex } as CSSProperties}
          >
            {stackIndex === stackSize - 1 ? (
              <GameCard card={FACE_DOWN_CARD} faceDown />
            ) : (
              <span className="cut-stock" />
            )}
          </div>
        );
      })}
    </div>
  );
}

const dealOrder = definePrimitive({
  name: "deal-order",
  options: { value: "list", onValueChange: "callback" },
  state: ({ value }: { value: string[]; onValueChange: (order: string[]) => void }) => ({
    value,
    moving: null as ReorderDraft | null,
  }),
  sync: ({ value }) => ({ value }),
  api(context) {
    const change = createChange(context);
    return {
      reorder: createReorder(context, {
        slot: "seat",
        key: "value",
        draft: "moving",
        set: (order, details) => change("value", order, details),
        message: ({ label, position, total }) =>
          m.deal_order_position({ player: label, position, total }),
      }),
    };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
      attrs: () => ({ role: "listbox" }),
    }),
    seat: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        role: "option",
        tabindex: "0",
        "aria-selected": String(api.reorder.moving(state, key)),
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
  }),
});
const Order = createParts(dealOrder, { root: "div", seat: "div" });

function PlayerOrder({
  players,
  value,
  onChange,
}: {
  players: PlayerSnapshot[];
  value: number[];
  onChange: (order: number[]) => void;
}) {
  const hint = useId();
  return (
    <>
      <span className="sr-only" id={hint}>
        {m.deal_order_keyboard()}
      </span>
      <Order.Root
        data-deal-order=""
        aria-label={m.player_order()}
        className="flex flex-col gap-2.5"
        value={value.map(String)}
        onValueChange={(order) => onChange(order.map(Number))}
      >
        {({ order }) =>
          order.map((key, position) => {
            const player = players[Number(key)];
            if (!player) return null;
            return (
              <Order.Seat
                key={player.playerId}
                value={key}
                aria-label={player.name}
                aria-describedby={hint}
                className="min-w-0 cursor-grab touch-none rounded-2xl select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing aria-selected:ring-2 aria-selected:ring-primary"
              >
                <Item variant="muted" size="sm">
                  <ItemMedia>
                    <Badge variant="secondary">{position + 1}</Badge>
                  </ItemMedia>
                  <ItemContent className="min-w-0 flex-row items-center justify-between">
                    <ItemTitle className="min-w-0">
                      <span className="truncate">{player.name}</span>
                    </ItemTitle>
                    <ItemDescription className="shrink-0">
                      {m.seat_number({ number: player.seat + 1 })}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <HugeiconsIcon icon={DragDropVerticalIcon} strokeWidth={2} />
                  </ItemActions>
                </Item>
              </Order.Seat>
            );
          })
        }
      </Order.Root>
    </>
  );
}

function DeckCutFieldGroup({
  clampedCutSize,
  maxCutSize,
  setCutSize,
}: {
  clampedCutSize: number;
  maxCutSize: number;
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
            <DeckCutVisualization clampedCutSize={clampedCutSize} />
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
          value={clampedCutSize}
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
  onOrderChange,
}: {
  players: PlayerSnapshot[];
  dealMode: DealMode;
  tapOrder: number[];
  setDealMode: Dispatch<SetStateAction<DealMode>>;
  onOrderChange: (order: number[]) => void;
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
          <PlayerOrder players={players} value={tapOrder} onChange={onOrderChange} />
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
  const dealerName = players[pendingDealChoice.dealerIndex]?.name ?? null;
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
    <Card data-deal-step={dealStep} size="sm" className="w-full">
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
              setCutSize={setCutSize}
            />
          ) : (
            <DealModeFieldGroup
              players={players}
              dealMode={dealMode}
              tapOrder={tapOrder}
              setDealMode={setDealMode}
              onOrderChange={setTapOrder}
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
              size="lg"
              className="mr-2"
              onClick={() => setDealStep("cut")}
            >
              <HugeiconsIcon icon={ArrowLeft02Icon} strokeWidth={2} data-icon="inline-start" />
              {m.back()}
            </Button>
          ) : null}
          <Button
            type="button"
            size="lg"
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
