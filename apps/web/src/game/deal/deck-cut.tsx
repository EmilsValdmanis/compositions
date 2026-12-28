import type { CSSProperties, Dispatch, SetStateAction } from "react";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { FACE_DOWN_CARD } from "#/game/cards/card";
import { GameCard } from "#/game/cards/game-card";
import { Badge } from "#/components/ui/badge";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "#/components/ui/field";
import { Item, ItemContent, ItemFooter, ItemMedia, ItemTitle } from "#/components/ui/item";
import { Slider } from "#/components/ui/slider";
import { m } from "#/paraglide/messages.js";

export const GAME_DECK_CARD_COUNT = 108;
const DECK_VISUAL_CARD_COUNT = 18;

export function clampCutSize(rawCutSize: string, maxCutSize: number) {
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
    <div
      className="cut-preview relative mx-auto h-35 w-full max-w-sm overflow-clip [--table-card-width:4.5rem] compact-height:h-27 compact-height:[--table-card-width:3.25rem]"
      aria-hidden="true"
    >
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

export function DeckCutFieldGroup({
  clampedCutSize,
  maxCutSize,
  setCutSize,
}: {
  clampedCutSize: number;
  maxCutSize: number;
  setCutSize: Dispatch<SetStateAction<string>>;
}) {
  return (
    <FieldGroup compact>
      <Item variant="accent">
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
