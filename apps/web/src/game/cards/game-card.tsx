import type { ReactNode } from "react";
import { rankLabel, type DisplayCard } from "./card";
import { cardName } from "./card-name";
import { Badge } from "#/components/ui/badge";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const suitPaths: Record<number, string> = {
  0: "M32 57C24 48 2 34 2 18C2 1 24 -3 32 12C40 -3 62 1 62 18C62 34 40 48 32 57Z",
  1: "M32 0L59 32L32 64L5 32Z",
  2: "M32 1C19 1 14 16 22 25C9 20 1 29 1 39C1 53 19 59 29 46Q28 55 21 62H43Q36 55 35 46C45 59 63 53 63 39C63 29 55 20 42 25C50 16 45 1 32 1Z",
  3: "M32 1C26 10 2 24 2 38C2 53 20 57 29 45Q28 55 21 62H43Q36 55 35 45C44 57 62 53 62 38C62 24 38 10 32 1Z",
};

function JokerPrint() {
  return (
    <>
      <svg viewBox="0 0 128 180" aria-hidden="true">
        <path
          transform="translate(2 1) scale(.85)"
          d="m29 9 6 13 15 2-11 11 3 15-13-7-13 7 3-15L8 24l15-2z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          fill="var(--joker-spark, #1645bc)"
          d="M102 9h4v5h3v3h5v4h-5v3h-3v5h-4v-5h-3v-3h-5v-4h5v-3h3Z"
        />
        <path
          fill="var(--joker-glint, #e74838)"
          d="M86 24h3v3h2v2h3v3h-3v2h-2v3h-3v-3h-2v-2h-3v-3h3v-2h2Z"
        />
      </svg>
      <span className="pearl-joker" />
    </>
  );
}

function CardPrint({ card }: { card: DisplayCard }) {
  if (card.isJoker) return <JokerPrint />;
  const rank = rankLabel(card.rank);
  const path = suitPaths[card.suit ?? -1];
  return (
    <>
      <span className="pearl-rank" translate="no" aria-hidden="true">
        {rank ?? "?"}
      </span>
      {path && rank ? (
        <svg viewBox="0 0 128 180" aria-hidden="true" fill="currentColor">
          <path d={path} transform="translate(13 67) scale(.5)" />
          <g transform="translate(48 65) scale(1.06)">
            <path d={path} />
            <path className="pearl-pip" d={path} />
          </g>
        </svg>
      ) : null}
    </>
  );
}

type GameCardDecoration = {
  label?: ReactNode;
  footer?: ReactNode;
  highlight?: "new" | "addition" | "joker_reclaim";
};

export type GameCardProps = {
  card: DisplayCard;
  screenReaderLabel?: string;
  size?: "hand" | "default" | "compact" | "pile";
  className?: string;
  faceDown?: boolean;
  decoration?: GameCardDecoration;
  invalid?: boolean;
};

export function gameCardProps({
  card,
  screenReaderLabel,
  size = "default",
  className,
  faceDown,
  decoration,
  invalid,
}: GameCardProps) {
  const accessibleName = faceDown ? m.face_down_card() : cardName(card);
  return {
    "data-game-card": true,
    "data-card-size": size,
    "data-card-rank": faceDown ? undefined : card.rank,
    "data-card-suit": faceDown ? undefined : card.suit,
    "data-card-joker": (!faceDown && card.isJoker) || undefined,
    "data-card-back": faceDown || undefined,
    "data-highlight": decoration?.highlight,
    title: accessibleName,
    role: screenReaderLabel ? "img" : undefined,
    "aria-label": screenReaderLabel ?? accessibleName,
    "aria-invalid": invalid || undefined,
    className: cn(
      "pearl-card relative isolate grid shrink-0 place-items-center select-none",
      className,
    ),
    children: (
      <>
        <span className="pearl-paper" aria-hidden="true">
          {faceDown ? <span className="pearl-waves" /> : <CardPrint card={card} />}
        </span>
        {decoration?.label ? <div className="pearl-label">{decoration.label}</div> : null}
        {decoration?.footer ? (
          <Badge
            variant="outline"
            className="absolute bottom-1 left-1/2 z-10 -translate-x-1/2 translate-y-1/2"
          >
            {decoration.footer}
          </Badge>
        ) : null}
      </>
    ),
  };
}

export function GameCard(props: GameCardProps) {
  return <div {...gameCardProps(props)} />;
}
