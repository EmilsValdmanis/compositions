import { type Dispatch, type SetStateAction, useState } from "react";
import ArrangeIcon from "@hugeicons/core-free-icons/ArrangeIcon";
import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type {
  DealingChoiceRequest,
  PendingDealChoiceSnapshot,
  PlayerSnapshot,
} from "@compositions/protocol";
import { handSize } from "@compositions/game";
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
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "#/components/ui/field";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "#/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { m } from "#/paraglide/messages.js";
import { GAME_DECK_CARD_COUNT, clampCutSize, DeckCutFieldGroup } from "./deck-cut";
import { PlayerOrder } from "./player-order";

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
    <FieldGroup compact>
      <FieldSet>
        <FieldLegend variant="label">{m.dealing_style()}</FieldLegend>
        <ToggleGroup
          layout="compact"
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
  const maxCutSize = Math.max(0, GAME_DECK_CARD_COUNT - activePlayerCount * handSize);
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
    <Card size="sm" className="w-full min-w-0 compact-height:[--card-spacing:--spacing(3)]">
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
          <Item variant="accent">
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
        <CardFooter layout="wrap">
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
