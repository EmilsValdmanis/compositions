import { bindDrag, createAutoScroll } from "@ui-sdk/core";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { m } from "#/paraglide/messages.js";
import {
  boardTarget,
  keyboardTarget,
  measureKeyboardTargets,
  overlayPosition,
} from "./hit-testing";
import type { DragSource, DragStore } from "./drag-store";
import {
  DISCARD_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionEdgeTargetFromDropId,
  tableCompositionJokerTargetFromDropId,
} from "./drop-targets";

type Actions = {
  tapHand: (id: string) => void;
  start: (card: DragSource) => void;
  hover: (target: string | null) => string | undefined;
  finish: (target: string | null) => void;
};

function targetName(id: string, el: HTMLElement) {
  const edge = tableCompositionEdgeTargetFromDropId(id);
  if (edge)
    return (edge.edge === "start" ? m.board_add_start : m.board_add_end)({
      number: edge.compositionIndex + 1,
    });
  const joker = tableCompositionJokerTargetFromDropId(id);
  if (joker) return m.board_take_joker({ number: joker.compositionIndex + 1 });
  if (id === DISCARD_DROP_ID) return m.discard();
  if (id === NEW_COMPOSITION_DROP_ID) return m.board_new_composition();
  const card = el.querySelector("[data-drag-id]");
  return el.getAttribute("aria-label") ?? card?.getAttribute("aria-label") ?? el.textContent ?? "";
}

function sourceOf(target: EventTarget | null) {
  const card =
    target instanceof Element ? target.closest<HTMLButtonElement>("button[data-drag-id]") : null;
  if (!card || card.disabled) return;
  const source = card.dataset.drawSource;
  return {
    card,
    id: card.dataset.dragId!,
    drawSource: source === "deck" || source === "discard" ? source : undefined,
  };
}

export function useCardDrag(
  boardRef: RefObject<HTMLElement | null>,
  dragStore: DragStore,
  actions: Actions,
) {
  const instructions = useId();
  const layer = useRef<HTMLDivElement>(null);
  const [announcement, announce] = useState("");
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });
  useLayoutEffect(() => {
    const board = boardRef.current;
    const overlay = layer.current;
    if (!board || !overlay) return;
    let cleanup: (() => void) | undefined;

    const start = (source: NonNullable<ReturnType<typeof sourceOf>>, keyboard: boolean) => {
      const { card, id } = source;
      const rect = card.getBoundingClientRect();
      overlay.style.width = rect.width + "px";
      const move = (x: number, y: number) => {
        overlay.style.transform = overlayPosition(x, y, rect.width, rect.height);
      };
      move(rect.left, rect.top);
      // A quick press, move and release can all arrive before the first paint.
      flushSync(() => latest.current.start(source));
      let last: string | null = null;
      let preview: string | null = null;
      const hover = (target: string | null) => {
        if (preview === target) return preview;
        last = target;
        // Entering a draft opens a slot. The card we hit can now be the
        // next slot over, so compare new moves with the preview's ID.
        preview = latest.current.hover(target) ?? target;
        dragStore.setState((current) =>
          current && current.over !== preview ? { ...current, over: preview } : current,
        );
        return preview;
      };
      const finish = (target: string | null = last, restoreFocus = true) => {
        cleanup?.();
        cleanup = undefined;
        dragStore.setState(() => null);
        latest.current.finish(target === last ? preview : target);
        if (keyboard) {
          announce(target ? m.board_dropped() : m.board_cancelled());
          if (!restoreFocus) return;
          requestAnimationFrame(() => {
            if (!board.isConnected) return;
            const cards = Array.from(
              board.querySelectorAll<HTMLButtonElement>("[data-drag-id]:enabled"),
            );
            (cards.find((button) => button.dataset.dragId === id) ?? cards[0])?.focus({
              preventScroll: true,
            });
          });
        }
      };
      return { move, hover, finish, rect };
    };

    const onKey = (down: KeyboardEvent) => {
      if (cleanup || down.code !== "Space" || down.repeat || down.defaultPrevented) return;
      const source = sourceOf(down.target);
      if (!source) return;
      down.preventDefault();
      const { move, hover, finish } = start(source, true);
      let currentId = source.id;
      announce(m.board_lifted({ card: source.card.getAttribute("aria-label") ?? "" }));
      const cancel = () => finish(null, false);
      const keydown = (event: KeyboardEvent) => {
        const key = event.code;
        if (
          ![
            "Escape",
            "Enter",
            "Space",
            "Tab",
            "ArrowRight",
            "ArrowLeft",
            "ArrowUp",
            "ArrowDown",
          ].includes(key)
        )
          return;
        if (key !== "Tab") event.preventDefault();
        event.stopPropagation();
        if (key === "Escape" || key === "Tab") return finish(null, key !== "Tab");
        if (key === "Space" || key === "Enter") {
          if (!event.repeat) finish(currentId);
          return;
        }
        const targets = measureKeyboardTargets(board);
        // Hovering a hand card immediately moves the source into its place.
        // Follow that source on the next key.
        const last = targets.find((t) => t.id === currentId);
        const moved = last?.inHand && targets.find((t) => t.id === source.id && t.inHand);
        const current = moved ||
          last || {
            id: source.id,
            rect: source.card.getBoundingClientRect(),
            el: source.card,
            inHand: false,
          };
        const next = keyboardTarget(targets, current, key);
        if (!next) return;
        next.el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        const rect = next.el.getBoundingClientRect();
        move(rect.left, rect.top);
        currentId = hover(next.id) ?? next.id;
        announce(targetName(next.id, next.el));
      };
      document.addEventListener("keydown", keydown, true);
      window.addEventListener("blur", cancel);
      cleanup = () => {
        document.removeEventListener("keydown", keydown, true);
        window.removeEventListener("blur", cancel);
      };
    };

    // A handled pointer gesture can still produce a compatibility click.
    // Keyboard and assistive activation keep the native button path.
    let suppressClickWithin: Element | undefined;
    const onClick = (event: MouseEvent) => {
      if (
        event.detail &&
        suppressClickWithin &&
        event.target instanceof Node &&
        suppressClickWithin.contains(event.target)
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
      suppressClickWithin = undefined;
    };
    const onPointer = (down: PointerEvent) => {
      suppressClickWithin = undefined;
      if (cleanup || down.button !== 0 || !down.isPrimary || down.defaultPrevented) return;
      // Resolve the painted order at contact, before a raised neighbour can
      // take focus or a touch browser can retarget the click.
      const contact = down.target;
      if (!(contact instanceof Element)) return;
      const fan = contact.closest(".hand-fan");
      const visible = fan
        ? document
            .elementsFromPoint(down.clientX, down.clientY)
            .find((el) => el.matches("button[data-drag-id]") && fan.contains(el))
        : undefined;
      const source = sourceOf(visible ?? contact);
      if (!source) return;
      const touch = down.pointerType === "touch";
      const threshold = touch ? 8 : 4;
      let session: ReturnType<typeof start> | undefined;
      let point = down;
      const activate = () => {
        session = start(source, false);
      };
      const timer = touch
        ? window.setTimeout(() => {
            if (!source.card.isConnected || source.card.disabled) return;
            // Capture at pickup, even if a long press ends without a move.
            if (
              board.hasPointerCapture?.(down.pointerId) ||
              contact.hasPointerCapture?.(down.pointerId)
            ) {
              board.setPointerCapture(down.pointerId);
            }
            activate();
          }, 180)
        : undefined;
      // Preserve a quick horizontal swipe to scroll the hand. Once the hold
      // activates, prevent the browser taking the pointer mid-drag.
      const preventPan = (event: Event) => {
        if (session && event.cancelable) event.preventDefault();
      };
      // Touch events stay on the original target, even if a different card
      // was painted on top or entering a draft detached the target.
      if (touch) contact.addEventListener("touchmove", preventPan, { passive: false });
      const hit = (event: PointerEvent) => boardTarget(board, event.clientX, event.clientY);
      const scroll = createAutoScroll({
        edge: 28,
        speed: 9,
        inset: (el) =>
          el.hasAttribute("data-board-scroll") ? 0 : -Math.max(innerWidth, innerHeight),
        onScroll: () => session?.hover(hit(point)),
      });
      const stop = bindDrag(board, down, {
        threshold,
        cancelOnEscape: true,
        onStart: () => {
          if (touch && !session) {
            cleanup?.();
            cleanup = undefined;
            return false;
          }
          if (!session) activate();
        },
        onMove: ({ x, y, event }) => {
          if (!session) return;
          point = event;
          const target = hit(event);
          session.move(session.rect.left + x - down.clientX, session.rect.top + y - down.clientY);
          session.hover(target);
          scroll.update(x, y);
        },
        onEnd: (event, cancelled) => {
          if (session) {
            const heldInPlace = touch && point === down;
            if (heldInPlace && !cancelled) suppressClickWithin = fan || source.card;
            // Opening a draft gap can move the row under a stationary
            // pointer. Only hit-test again if release brought a new position.
            const moved = event.clientX !== point.clientX || event.clientY !== point.clientY;
            session.finish(cancelled || heldInPlace ? null : moved ? hit(event) : undefined);
          } else {
            cleanup?.();
            cleanup = undefined;
            if (
              fan &&
              !cancelled &&
              source.card.isConnected &&
              Math.abs(event.clientX - down.clientX) < threshold &&
              Math.abs(event.clientY - down.clientY) < threshold
            ) {
              suppressClickWithin = fan;
              latest.current.tapHand(source.id);
            }
          }
        },
      });
      cleanup = () => {
        window.clearTimeout(timer);
        contact.removeEventListener("touchmove", preventPan);
        scroll.stop();
        stop();
      };
    };
    board.addEventListener("pointerdown", onPointer);
    board.addEventListener("click", onClick, true);
    board.addEventListener("keydown", onKey);
    return () => {
      cleanup?.();
      dragStore.setState(() => null);
      board.removeEventListener("pointerdown", onPointer);
      board.removeEventListener("click", onClick, true);
      board.removeEventListener("keydown", onKey);
    };
  }, [boardRef, dragStore]);
  return { layer, instructions, announcement };
}
