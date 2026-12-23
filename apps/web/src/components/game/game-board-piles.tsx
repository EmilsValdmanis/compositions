import { type CardSnapshot } from "@compositions/protocol";
import { DiscardDropZone } from "#/components/game/discard-drop-zone";
import { DrawCard } from "#/components/game/game-card-input";
import { FACE_DOWN_CARD, type DisplayCard } from "#/components/game/card";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Card, CardContent } from "#/components/ui/card";
import { m } from "#/paraglide/messages.js";

function TableCardPile({
  count,
  card,
  faceDown,
  canDraw,
  countOnCard,
  motionSource,
}: {
  count: number;
  card: DisplayCard;
  faceDown?: boolean;
  canDraw: boolean;
  countOnCard?: boolean;
  motionSource: "deck" | "discard";
}) {
  const accessibleLabel = `${motionSource === "deck" ? m.draw() : m.discard()}: ${m.cards_count({ count })}`;

  return (
    <div
      className="grid min-w-0 place-items-center"
      data-card-motion-source={motionSource}
      role="group"
      aria-label={accessibleLabel}
    >
      {count > 0 ? (
        <div className="relative">
          <DrawCard card={card} faceDown={faceDown} source={motionSource} disabled={!canDraw} />
          {countOnCard ? (
            <span className="pointer-events-none absolute inset-0 grid place-items-center">
              <AnimatedNumber value={count} />
            </span>
          ) : null}
        </div>
      ) : (
        <div
          className="grid h-20 w-14 place-items-center rounded-2xl border border-dashed border-border/70 xl:h-24 xl:w-16"
          aria-hidden="true"
        >
          {countOnCard ? <AnimatedNumber value={0} /> : null}
        </div>
      )}
    </div>
  );
}

export function GameBoardPiles({
  drawPileCount,
  discardPileCount,
  topDiscardCard,
  canDrawDeck,
  canDrawDiscard,
  canDiscard,
}: {
  drawPileCount: number;
  discardPileCount: number;
  topDiscardCard: CardSnapshot | null;
  canDrawDeck: boolean;
  canDrawDiscard: boolean;
  canDiscard: boolean;
}) {
  return (
    <Card size="sm">
      <CardContent className="grid grid-cols-2 items-center">
        <TableCardPile
          count={drawPileCount}
          card={FACE_DOWN_CARD}
          faceDown
          canDraw={canDrawDeck}
          countOnCard
          motionSource="deck"
        />

        <DiscardDropZone disabled={!canDiscard}>
          <TableCardPile
            count={discardPileCount}
            card={topDiscardCard ?? FACE_DOWN_CARD}
            canDraw={canDrawDiscard}
            motionSource="discard"
          />
        </DiscardDropZone>
      </CardContent>
    </Card>
  );
}
