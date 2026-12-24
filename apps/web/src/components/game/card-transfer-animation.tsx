import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { type GameSnapshot } from "@compositions/protocol";
import { cardPosition, type PendingTap } from "./use-tap-motion";
import { GameCard } from "#/components/game/game-card";
import {
  type CardTransfer,
  inferCardTransfer,
  inferTappedTransfer,
  inferCompletedCompositionCollection,
} from "#/components/game/card-transfer-state";
import { shouldReduceMotion } from "#/lib/reduced-motion";

type Flight = CardTransfer & {
  id: number;
  width: number;
  startLeft: number;
  startTop: number;
  translateX: number;
  translateY: number;
  tap?: { destination: HTMLElement; scale: number };
};

const CARD_TRANSFER_DURATION_MS = 420;
export const CARD_TRANSFER_PLAYER_SCALE = 0.34;

export function buildCardTransferKeyframes(
  flight: Pick<Flight, "source" | "target" | "translateX" | "translateY">,
): Keyframe[] {
  const movingToPlayer = flight.target === "player";
  const startScale = flight.source === "player" ? CARD_TRANSFER_PLAYER_SCALE : 1;
  const endScale = movingToPlayer ? CARD_TRANSFER_PLAYER_SCALE : 1;
  const nearTargetScale = movingToPlayer ? 0.46 : 0.94;

  return [
    {
      opacity: flight.source === "player" ? 0.35 : 1,
      transform: `translate3d(0, 0, 0) scale(${startScale}) rotate(-2deg)`,
    },
    {
      offset: 0.82,
      opacity: 1,
      transform: `translate3d(${flight.translateX}px, ${flight.translateY}px, 0) scale(${nearTargetScale}) rotate(2deg)`,
    },
    {
      opacity: movingToPlayer ? 0.15 : 1,
      transform: `translate3d(${flight.translateX}px, ${flight.translateY}px, 0) scale(${endScale}) rotate(0deg)`,
    },
  ];
}

export function tapKeyframes(
  { source, translateX: x, translateY: y }: Pick<Flight, "source" | "translateX" | "translateY">,
  scale: number,
): Keyframe[] {
  const turn = source === "deck" ? -180 : 0;
  const tilt = source === "discard" ? 5 : -3;
  return [
    {
      transform: `perspective(750px) translate3d(0,0,0) rotateZ(${tilt}deg) rotateY(${turn}deg) scale(1)`,
    },
    {
      offset: 0.46,
      transform: `perspective(750px) translate3d(${x * 0.46}px,${y * 0.46 - 18}px,42px) rotateZ(-6deg) rotateY(${turn * 0.5}deg) scale(${(scale + 1) / 2})`,
    },
    {
      transform: `perspective(750px) translate3d(${x}px,${y}px,0) rotateZ(5deg) rotateY(0deg) scale(${scale})`,
    },
  ];
}

function findPlayerAnchor(board: HTMLElement, playerId: string) {
  return Array.from(board.querySelectorAll<HTMLElement>("[data-card-motion-player]")).find(
    (element) => element.dataset.cardMotionPlayer === playerId,
  );
}

function findPileAnchor(board: HTMLElement, pile: "deck" | "discard") {
  return board.querySelector<HTMLElement>(`[data-card-motion-source="${pile}"]`);
}

export function CardTransferAnimation({
  boardRef,
  pendingTap,
  game,
  viewerPlayerId,
}: {
  boardRef: RefObject<HTMLDivElement | null>;
  pendingTap: RefObject<PendingTap | null>;
  game: GameSnapshot | null;
  viewerPlayerId: string;
}) {
  const previousGameRef = useRef<GameSnapshot | null>(null);
  const nextFlightIdRef = useRef(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);

  useLayoutEffect(() => {
    const previous = previousGameRef.current;
    previousGameRef.current = game;

    if (!previous || !game || !boardRef.current) return;

    const pending = pendingTap.current;
    if (pending) {
      const { before, action, origin } = pending;
      const local = inferTappedTransfer(before, game, action);
      if (local || before.round !== game.round || before.turn.number !== game.turn.number)
        pendingTap.current = null;
      if (local && !shouldReduceMotion()) {
        const destination = boardRef.current.querySelector<HTMLElement>(
          local.handKey
            ? `[data-hand-key="${local.handKey}"] [data-game-card]`
            : '[data-card-motion-source="discard"] [data-game-card]',
        );
        if (!destination || !origin.width || !destination.offsetWidth) return;
        const to = cardPosition(destination);
        setFlight({
          ...local,
          id: nextFlightIdRef.current++,
          width: origin.width,
          startLeft: origin.x,
          startTop: origin.y,
          translateX: to.x - origin.x,
          translateY: to.y - origin.y,
          tap: { destination, scale: to.width / origin.width },
        });
        return;
      }
    }

    const transfer = inferCardTransfer(previous, game, viewerPlayerId);
    if (!transfer) return;
    if (transfer.source === "player" && inferCompletedCompositionCollection(previous, game)) {
      return;
    }

    const playerAnchor = findPlayerAnchor(boardRef.current, transfer.actorPlayerId);
    const pileAnchor = findPileAnchor(
      boardRef.current,
      transfer.source === "deck" ? "deck" : "discard",
    );
    const sourceAnchor = transfer.source === "player" ? playerAnchor : pileAnchor;
    const targetAnchor = transfer.target === "player" ? playerAnchor : pileAnchor;

    if (!sourceAnchor || !targetAnchor) return;

    const start = cardPosition(sourceAnchor);
    const target = cardPosition(targetAnchor);
    const id = nextFlightIdRef.current;
    nextFlightIdRef.current += 1;
    setFlight({
      ...transfer,
      id,
      width: pileAnchor?.offsetWidth ?? sourceAnchor.offsetWidth,
      startLeft: start.x,
      startTop: start.y,
      translateX: target.x - start.x,
      translateY: target.y - start.y,
    });
  }, [boardRef, game, viewerPlayerId, pendingTap]);

  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element || !flight) return;

    const reducedMotion = shouldReduceMotion();
    element.style.willChange = "transform, opacity";
    const tap = !reducedMotion && flight.tap;
    const duration = reducedMotion ? 160 : tap ? 280 : CARD_TRANSFER_DURATION_MS;
    // Keep the destination in layout, with its normal hit target, while
    // the moving card is in front of it. Cancelling restores it instantly.
    const arrival = tap
      ? tap.destination.animate([{ opacity: 0 }, { opacity: 0, offset: 0.87 }, { opacity: 1 }], {
          duration,
        })
      : null;
    const animation = element.animate(
      reducedMotion
        ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }]
        : tap
          ? tapKeyframes(flight, tap.scale)
          : buildCardTransferKeyframes(flight),
      {
        duration,
        easing:
          reducedMotion || tap
            ? "cubic-bezier(0.23, 1, 0.32, 1)"
            : "cubic-bezier(0.77, 0, 0.175, 1)",
        fill: "forwards",
      },
    );

    animation.onfinish = () => {
      element.style.willChange = "";
      setFlight((current) => (current?.id === flight.id ? null : current));
    };
    return () => {
      element.style.willChange = "";
      animation.cancel();
      arrival?.cancel();
    };
  }, [flight]);

  if (!flight || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={cardRef}
      className="pointer-events-none fixed top-(--y) left-(--x) z-50 -translate-x-1/2 -translate-y-1/2"
      style={
        {
          "--table-card-width": flight.width + "px",
          "--x": flight.startLeft + "px",
          "--y": flight.startTop + "px",
        } as CSSProperties
      }
      aria-hidden="true"
      data-flip={(flight.tap && flight.source === "deck") || undefined}
      data-card-transfer={flight.source === "player" ? "discard-place" : `${flight.source}-draw`}
    >
      <GameCard card={flight.card} faceDown={flight.faceDown} />
      {flight.tap && flight.source === "deck" ? <GameCard card={flight.card} faceDown /> : null}
    </div>,
    document.body,
  );
}
