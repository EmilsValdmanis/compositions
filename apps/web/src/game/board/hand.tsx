import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { shouldReduceMotion } from "#/lib/reduced-motion";
import { type HandEntry } from "#/game/cards/card";
import { GameBoardDraftDropZone } from "#/game/board/drafts/draft-drop-zone";
import { findHandCard } from "./motion/anchors";
import { HAND_DROP_ID } from "#/game/board/drag/drop-targets";
import { SortableCard } from "#/game/board/drag/card-input";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "#/components/ui/empty";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/paraglide/messages.js";

type GameBoardHandProps = {
  hasGame: boolean;
  hasDraftedCompositions: boolean;
  availableHandEntries: HandEntry[];
  revealedHandKey?: string;
  drawnKey?: string;
  dealIn: boolean;
};

function HandState({
  children,
  loading = false,
}: {
  children: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <Empty variant="panel">
      <EmptyHeader>
        {loading ? (
          <EmptyMedia variant="icon">
            <Spinner />
          </EmptyMedia>
        ) : null}
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function GameBoardHand({
  hasGame,
  hasDraftedCompositions,
  availableHandEntries,
  revealedHandKey,
  drawnKey,
  dealIn,
}: GameBoardHandProps) {
  const count = availableHandEntries.length;
  const scroll = useRef<HTMLDivElement>(null);
  const lastDraw = useRef(drawnKey);
  const shift = useRef(0);
  useLayoutEffect(() => {
    const fan = scroll.current?.firstElementChild;
    if (!dealIn || !fan || !fan.animate || shouldReduceMotion()) return;
    const cells = Array.from(fan.children);
    const animations = cells.map((cell, index) =>
      cell.animate(
        [
          {
            translate: `${(cells.length - 1 - index * 2) * 5}px 18px`,
            rotate: "-5deg",
            opacity: 0,
          },
          { translate: "0 0", rotate: "0deg", opacity: 1 },
        ],
        {
          duration: 143,
          delay: index * 7,
          easing: "cubic-bezier(.2,.82,.22,1)",
          fill: "backwards",
        },
      ),
    );
    return () => {
      for (const animation of animations) animation.cancel();
    };
  }, [dealIn]);

  useLayoutEffect(() => {
    if (revealedHandKey || drawnKey === lastDraw.current) return;
    lastDraw.current = drawnKey;
    const rail = scroll.current;
    if (!rail || !drawnKey) return;
    const card = findHandCard(rail, drawnKey);
    if (!card) return;
    // Settle the destination before the tap flight measures it. Only the
    // hand scrolls, and only by the distance needed to reveal the new card.
    const bounds = rail.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    const before = rail.scrollLeft;
    rail.scrollLeft +=
      Math.max(0, rect.right - bounds.right + 6) + Math.min(0, rect.left - bounds.left - 6);
    shift.current = rail.scrollLeft - before;
    const glow = "0 0 0 3px #ffd26b, 0 0 16px 3px #ffcd5680";
    const arrival = card.animate?.(
      shouldReduceMotion()
        ? [{ boxShadow: glow }, { boxShadow: glow }]
        : [{ boxShadow: glow }, { boxShadow: glow, offset: 0.65 }, {}],
      { duration: 1500 },
    );
    return () => arrival?.cancel();
  }, [drawnKey, revealedHandKey]);
  useEffect(() => {
    const distance = shift.current;
    shift.current = 0;
    if (!distance || shouldReduceMotion()) return;
    const slide = scroll.current?.firstElementChild?.animate?.(
      [{ translate: `${distance}px 0` }, { translate: "0 0" }],
      { duration: 215, easing: "cubic-bezier(.2,.82,.22,1)" },
    );
    return () => slide?.cancel();
  }, [drawnKey, revealedHandKey]);
  return (
    <div>
      {hasGame ? (
        <GameBoardDraftDropZone
          id={HAND_DROP_ID}
          className="rounded-panel data-[over=true]:bg-hand-hover"
        >
          {availableHandEntries.length ? (
            <div
              ref={scroll}
              data-board-scroll=""
              className="hand-scroll no-scrollbar touch-pan-x overflow-x-auto overflow-y-hidden overscroll-none @max-[30rem]/board:-mx-2"
            >
              <div
                className="hand-fan mx-auto grid w-max"
                style={{ "--columns": count } as CSSProperties}
              >
                {availableHandEntries.map((entry, index) => (
                  <div
                    key={entry.key}
                    className="hand-cell pointer-events-none focus-within:has-focus-visible:z-3"
                    data-hand-key={entry.key}
                    style={{ "--position": index - (count - 1) / 2 } as CSSProperties}
                  >
                    <SortableCard
                      card={entry.card}
                      size="hand"
                      id={entry.key}
                      className={entry.key === revealedHandKey ? "invisible" : undefined}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <HandState>
              {hasDraftedCompositions ? m.all_cards_staged() : m.no_cards_in_hand()}
            </HandState>
          )}
        </GameBoardDraftDropZone>
      ) : (
        <HandState loading>{m.waiting_game_snapshot()}</HandState>
      )}
    </div>
  );
}
