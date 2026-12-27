import { use, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { GameSnapshot } from "@compositions/protocol";
import { recycledDeck } from "./card-transfer-state";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { DiscardDropZone } from "./discard-drop-zone";
import { DrawCard } from "./game-card-input";
import { FACE_DOWN_CARD, type DisplayCard } from "./card";
import { cardName } from "./game-card-utils";
import { BoardSelection } from "./use-board-selection";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { m } from "#/paraglide/messages.js";

function TableCardPile({
  count,
  displayCount = count,
  card,
  canDraw,
  source,
}: {
  count: number;
  displayCount?: number;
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
    displayCount <= 1
      ? 0
      : isDeck
        ? Math.min(6, Math.ceil(displayCount / 10))
        : Math.min(3, Math.ceil(displayCount / 4));

  return (
    <div
      className="card-pile"
      data-card-motion-source={source}
      data-drawable={canDraw || undefined}
      data-stack={displayCount > 1 || undefined}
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
                <AnimatedNumber value={displayCount} />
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
  game,
  canDrawDeck,
  canDrawDiscard,
  canDiscard,
}: {
  game: GameSnapshot | null;
  canDrawDeck: boolean;
  canDrawDiscard: boolean;
  canDiscard: boolean;
}) {
  const previous = useRef(game);
  const reduced = useShouldReduceMotion();
  const [refill, setRefill] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = game;
    if (reduced || !before || !game || !recycledDeck(before, game)) {
      setRefill(undefined);
      return;
    }
    // Animate the display only. Both piles are playable throughout.
    setRefill(0);
    const start = performance.now();
    const timer = window.setInterval(() => {
      const progress = (performance.now() - start) / 480;
      if (progress >= 1) {
        window.clearInterval(timer);
        setRefill(undefined);
      } else setRefill(Math.floor(progress * game.drawPileCount));
    }, 40);
    return () => window.clearInterval(timer);
  }, [game, reduced]);
  const drawPileCount = game?.drawPileCount ?? 0;
  return (
    <div className="piles" data-drawing={canDrawDeck || canDrawDiscard || undefined}>
      <TableCardPile
        count={drawPileCount}
        displayCount={refill}
        card={FACE_DOWN_CARD}
        canDraw={canDrawDeck}
        source="deck"
      />
      <DiscardDropZone disabled={!canDiscard}>
        <TableCardPile
          count={game?.discardPile.length ?? 0}
          displayCount={refill === undefined ? undefined : drawPileCount - refill + 1}
          card={game?.discardPile[0] ?? FACE_DOWN_CARD}
          canDraw={canDrawDiscard}
          source="discard"
        />
      </DiscardDropZone>
    </div>
  );
}
