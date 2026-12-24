import { use, useId, type CSSProperties } from "react";
import type { CardSnapshot } from "@compositions/protocol";
import { DiscardDropZone } from "./discard-drop-zone";
import { DrawCard } from "./game-card-input";
import { FACE_DOWN_CARD, type DisplayCard } from "./card";
import { cardName } from "./game-card-utils";
import { BoardSelection } from "./use-board-selection";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { m } from "#/paraglide/messages.js";

function TableCardPile({
  count,
  card,
  canDraw,
  source,
}: {
  count: number;
  card: DisplayCard;
  canDraw: boolean;
  source: "deck" | "discard";
}) {
  const selection = use(BoardSelection);
  const buttonId = useId();
  const isDeck = source === "deck";
  const label = isDeck ? m.draw() : m.discard();
  const discard = !isDeck && selection?.discardable;
  const depth =
    count <= 1
      ? 0
      : isDeck
        ? Math.min(6, Math.ceil(count / 10))
        : Math.min(3, Math.ceil(count / 4));

  return (
    <div
      className="card-pile"
      data-card-motion-source={source}
      data-drawable={canDraw || undefined}
      data-stack={count > 1 || undefined}
      data-empty={!count || undefined}
      style={{ "--pile-depth": depth } as CSSProperties}
      role="group"
      aria-label={`${label}: ${m.cards_count({ count })}`}
    >
      <div className="pile-paper">
        {count > 0 ? (
          <>
            <DrawCard
              buttonId={buttonId}
              card={card}
              faceDown={isDeck}
              source={source}
              disabled={!canDraw}
            />
            {isDeck ? (
              <span className="deck-count">
                <AnimatedNumber value={count} />
              </span>
            ) : null}
          </>
        ) : (
          <div className="empty-pile" aria-hidden="true">
            {isDeck ? 0 : "+"}
          </div>
        )}
        {discard ? (
          <button
            className="pile-target"
            type="button"
            aria-label={m.board_place_discard({ card: cardName(discard.card) })}
            onClick={selection.discard}
          />
        ) : null}
      </div>
      {canDraw && count > 0 ? (
        <label className="pile-label" htmlFor={buttonId} id={`${buttonId}-action`}>
          {isDeck ? m.draw() : m.board_take_discard()}
        </label>
      ) : null}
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
    <div className="piles" data-drawing={canDrawDeck || canDrawDiscard || undefined}>
      <TableCardPile
        count={drawPileCount}
        card={FACE_DOWN_CARD}
        canDraw={canDrawDeck}
        source="deck"
      />
      <DiscardDropZone disabled={!canDiscard}>
        <TableCardPile
          count={discardPileCount}
          card={topDiscardCard ?? FACE_DOWN_CARD}
          canDraw={canDrawDiscard}
          source="discard"
        />
      </DiscardDropZone>
    </div>
  );
}
