import { useLayoutEffect, useRef, type RefObject } from "react";
import type { GameSnapshot } from "@compositions/protocol";
import type { TapAction } from "./card-transfer-state";
import { shouldReduceMotion } from "#/lib/reduced-motion";

type CardPosition = { x: number; y: number; width: number };

export function cardPosition(element: HTMLElement): CardPosition {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: element.offsetWidth };
}

export type PendingTap = {
  action: TapAction;
  origin: CardPosition;
  before: GameSnapshot;
};

// A tap has no drag overlay. Record its origin before a change in the hand
// or the pile size can move it. The game snapshot will confirm the move.
export function useTapMotion(boardRef: RefObject<HTMLElement | null>, game: GameSnapshot | null) {
  const pending = useRef<PendingTap | null>(null);
  const beforeLayout = useRef<{
    hand: Map<HTMLElement, CardPosition>;
    table: Set<HTMLElement>;
  } | null>(null);

  function capture(action: TapAction) {
    pending.current = null;
    const board = boardRef.current;
    if (!board || !game || !board.animate || shouldReduceMotion()) return;
    const source = board.querySelector<HTMLElement>(
      action.source === "player"
        ? '.hand-cell [aria-pressed="true"]'
        : `[data-card-motion-source="${action.source}"] [data-game-card]`,
    );
    if (source) pending.current = { action, before: game, origin: cardPosition(source) };
  }

  function beforeReflow() {
    const board = boardRef.current;
    if (!board || !board.animate || shouldReduceMotion()) return;
    const cells = board.querySelectorAll<HTMLElement>(".hand-cell");
    beforeLayout.current = {
      hand: new Map(Array.from(cells, (node) => [node, cardPosition(node)])),
      table: new Set(board.querySelectorAll<HTMLElement>(".board-table button[data-game-card]")),
    };
  }

  // A local placement, undo or sort commits synchronously. Don't animate
  // socket updates, drag previews, or the initial deal with this effect.
  useLayoutEffect(() => {
    const before = beforeLayout.current;
    beforeLayout.current = null;
    const board = boardRef.current;
    if (!before || !board || shouldReduceMotion()) return;

    // Read every destination together, then let the compositor do the work.
    const cells = board.querySelectorAll<HTMLElement>(".hand-cell");
    const table = board.querySelectorAll<HTMLElement>(".board-table button[data-game-card]");
    const moves = Array.from(cells, (node) => {
      const from = before.hand.get(node);
      if (!from) return { node, x: 0, y: -14 };
      const to = cardPosition(node);
      return { node, x: from.x - to.x, y: from.y - to.y };
    });
    const easing = "cubic-bezier(.2,.82,.22,1)";
    for (const { node, x, y } of moves) {
      if (Math.abs(x) + Math.abs(y) < 1) continue;
      node.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], {
        composite: "add",
        duration: 230,
        easing,
      });
    }

    // Only the newly placed cards land. The table stays scrollable and
    // can accept another move immediately, even during the stagger.
    let delay = 0;
    for (const card of table) {
      if (before.table.has(card)) continue;
      card.animate(
        [
          { translate: "0 14px", scale: 1.07, opacity: 0.4 },
          { translate: "0 0", scale: 1, opacity: 1 },
        ],
        { duration: 185, delay, easing, fill: "backwards" },
      );
      delay = Math.min(delay + 24, 96);
    }
  });

  return {
    pending,
    capture,
    beforeReflow,
    cancel: () => {
      pending.current = null;
    },
  };
}
