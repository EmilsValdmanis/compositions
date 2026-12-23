import { rankLabel, type DisplayCard } from "#/components/game/card";
import { type ReactNode } from "react";
import {
  Clubs02Icon,
  Diamond01Icon,
  FavouriteIcon,
  JokerIcon,
  SpadesIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { cardName } from "#/components/game/game-card-utils";
import { cn } from "#/lib/utils";
import { Badge } from "#/components/ui/badge";
import { m } from "#/paraglide/messages.js";

const suitIcons = {
  0: FavouriteIcon,
  1: Diamond01Icon,
  2: Clubs02Icon,
  3: SpadesIcon,
};

function cardRankLabel(card: DisplayCard) {
  if (card.isJoker) {
    return "J";
  }

  return rankLabel(card.rank) ?? "?";
}

function cardSuitIcon(card: DisplayCard) {
  if (card.isJoker) {
    return JokerIcon;
  }

  return suitIcons[card.suit as keyof typeof suitIcons] ?? null;
}

function cardAccentClass(card: DisplayCard) {
  if (card.isJoker) {
    return "border-primary/40 bg-card text-primary";
  }

  if (card.suit === 0 || card.suit === 1) {
    return "border-border bg-card text-destructive";
  }

  return "border-border bg-card text-foreground";
}

type GameCardSize = "hand" | "default" | "compact";

const gameCardSizeClassNames: Record<GameCardSize, string> = {
  hand: "h-20 w-14 p-1.5 xl:h-32 xl:w-20 xl:p-2.5",
  default: "h-20 w-14 p-1.5 xl:h-24 xl:w-16 xl:p-2",
  compact: "h-16 w-11 rounded-lg p-1.5",
};

const cardCornerTextClassNames: Record<GameCardSize, string> = {
  hand: "text-xs/none xl:text-lg/none",
  default: "text-xs/none xl:text-sm/none",
  compact: "text-card-label/none",
};

const cardCornerStartInsetClassNames: Record<GameCardSize, string> = {
  hand: "left-1.5 top-1.5 xl:left-2.5 xl:top-2.5",
  default: "left-1.5 top-1.5 xl:left-2 xl:top-2",
  compact: "left-1.5 top-1.5",
};

const cardCornerEndInsetClassNames: Record<GameCardSize, string> = {
  hand: "bottom-1.5 right-1.5 xl:bottom-2.5 xl:right-2.5",
  default: "bottom-1.5 right-1.5 xl:bottom-2 xl:right-2",
  compact: "bottom-1.5 right-1.5",
};

const cardCenterSuitClassNames: Record<GameCardSize, string> = {
  hand: "size-6 xl:size-8",
  default: "size-6 xl:size-7",
  compact: "size-4.5",
};

function OutlinedCardIcon({ icon, className }: { icon: IconSvgElement; className?: string }) {
  return (
    <HugeiconsIcon
      icon={icon}
      className={cn("pointer-events-none", className)}
      strokeWidth={1.5}
      aria-hidden="true"
    />
  );
}

function CardCorner({ rank, size, end }: { rank: string; size: GameCardSize; end?: boolean }) {
  return (
    <span
      className={cn(
        "absolute z-10 font-semibold tracking-tighter",
        cardCornerTextClassNames[size],
        end ? cardCornerEndInsetClassNames[size] : cardCornerStartInsetClassNames[size],
      )}
    >
      {rank}
    </span>
  );
}

function JokerCardArt({ size }: { size: GameCardSize }) {
  return (
    <span className="pointer-events-none absolute inset-[18%] grid place-items-center">
      <OutlinedCardIcon icon={JokerIcon} className={cardCenterSuitClassNames[size]} />
    </span>
  );
}

function renderGameCardFace(card: DisplayCard, size: GameCardSize) {
  const rankLabel = cardRankLabel(card);
  const suitIcon = cardSuitIcon(card);

  return (
    <>
      <CardCorner rank={rankLabel} size={size} />
      {card.isJoker ? (
        <JokerCardArt size={size} />
      ) : suitIcon && card.rank ? (
        <OutlinedCardIcon icon={suitIcon} className={cardCenterSuitClassNames[size]} />
      ) : (
        <span
          className={cn(
            "pointer-events-none text-center font-semibold",
            cardCornerTextClassNames[size],
          )}
        >
          ?
        </span>
      )}
      <CardCorner rank={rankLabel} size={size} end />
    </>
  );
}

function renderGameCardBack() {
  return <span className="absolute inset-1.5 rounded-xl border border-foreground/10 bg-muted" />;
}

type GameCardDecoration = {
  label?: ReactNode;
  footer?: ReactNode;
  highlight?: "new" | "addition" | "joker_reclaim";
};

function decorationRingClassName(highlight?: GameCardDecoration["highlight"]) {
  switch (highlight) {
    case "new":
      return "border-primary/60 ring-1 ring-primary/60 ring-offset-2 ring-offset-background";
    case "addition":
    case "joker_reclaim":
      return "border-primary/70 ring-2 ring-primary ring-offset-2 ring-offset-background";
    default:
      return null;
  }
}

function invalidRingClassName(invalid?: boolean) {
  return invalid
    ? "border-destructive ring-2 ring-destructive ring-offset-2 ring-offset-background shadow-[0_0_0_1px_hsl(var(--destructive)/0.35)]"
    : null;
}

function GameCardDecorationLayer({ decoration }: { decoration?: GameCardDecoration }) {
  if (!decoration?.label && !decoration?.footer) {
    return null;
  }

  return (
    <>
      {decoration.label ? (
        <div className="absolute top-full left-1/2 z-10 mt-0.5 -translate-x-1/2 whitespace-nowrap">
          {decoration.label}
        </div>
      ) : null}
      {decoration.footer ? (
        <Badge
          variant="outline"
          className="absolute bottom-1 left-1/2 z-10 -translate-x-1/2 translate-y-1/2"
        >
          {decoration.footer}
        </Badge>
      ) : null}
    </>
  );
}

export type GameCardProps = {
  card: DisplayCard;
  size?: GameCardSize;
  className?: string;
  faceDown?: boolean;
  decoration?: GameCardDecoration;
  invalid?: boolean;
};

export function gameCardProps({
  card,
  size = "default",
  className,
  faceDown,
  decoration,
  invalid,
}: GameCardProps) {
  const accessibleName = faceDown ? m.face_down_card() : cardName(card);
  return {
    "data-game-card": true,
    "data-card-rank": card.rank,
    "data-card-suit": card.suit,
    "data-card-joker": card.isJoker || undefined,
    title: accessibleName,
    "aria-label": accessibleName,
    "aria-invalid": invalid || undefined,
    className: cn(
      "relative isolate grid shrink-0 place-items-center rounded-xl border shadow-sm transition duration-150 ease-card select-none",
      faceDown ? "border-border bg-card" : cardAccentClass(card),
      gameCardSizeClassNames[size],
      className,
      decorationRingClassName(decoration?.highlight),
      invalidRingClassName(invalid),
    ),
    children: (
      <>
        {faceDown ? renderGameCardBack() : renderGameCardFace(card, size)}
        <GameCardDecorationLayer decoration={decoration} />
      </>
    ),
  };
}

export function GameCard(props: GameCardProps) {
  return <div {...gameCardProps(props)} />;
}
