import { use, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { GameSnapshot } from "@compositions/protocol";
import { recycledDeck } from "#/game/board/motion/card-transfer-state";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { DiscardDropZone } from "#/game/board/drag/discard-drop-zone";
import { DrawCard } from "#/game/board/drag/card-input";
import { FACE_DOWN_CARD, type DisplayCard } from "#/game/cards/card";
import { cardName } from "#/game/cards/card-name";
import { BoardSelection } from "./selection-context";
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
      className="card-pile relative aspect-128/180 w-(--pile-size)"
      data-card-motion-source={source}
      data-drawable={canDraw || undefined}
      data-stack={displayCount > 1 || undefined}
      data-empty={!count || undefined}
      style={{ "--pile-depth": depth } as CSSProperties}
      role="group"
      aria-label={`${label}: ${m.cards_count({ count })}`}
    >
      <div className="pile-paper absolute inset-0">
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
              <span className="deck-count pointer-events-none absolute left-1/2 grid min-w-[65%] -translate-1/2 place-items-center bg-pearl leading-heading text-ink">
                <AnimatedNumber value={displayCount} />
              </span>
            ) : null}
          </>
        ) : (
          <div
            className="absolute inset-0 grid place-items-center rounded-card border-2 border-dashed border-on-scene/67 bg-pile-empty text-plus font-bold text-on-scene"
            aria-hidden="true"
          >
            {isDeck ? 0 : "+"}
          </div>
        )}
        {discard ? (
          <button
            className="pile-target absolute inset-0 z-2 grid cursor-pointer place-items-center rounded-card outline-2 outline-offset-6 outline-dashed outline-pearl"
            type="button"
            aria-label={m.board_place_discard({ card: cardName(discard.card) })}
            onClick={selection.discard}
          />
        ) : null}
      </div>
      {canDraw && count > 0 ? (
        <label
          className="absolute top-full left-1/2 grid min-h-7 min-w-full -translate-x-1/2 cursor-pointer touch-manipulation place-items-center text-pile/label font-heavy whitespace-nowrap text-on-scene select-none text-shadow-pile"
          htmlFor={buttonId}
          id={`${buttonId}-action`}
        >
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
    <div
      className="piles flex items-center"
      data-drawing={canDrawDeck || canDrawDiscard || undefined}
    >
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
