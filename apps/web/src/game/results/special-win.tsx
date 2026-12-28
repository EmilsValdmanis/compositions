import { cardsEqual, specialWin, type Card } from "@compositions/game";
import type { CSSProperties } from "react";
import { cn } from "#/lib/utils";
import { GameCard } from "#/game/cards/game-card";
import { m } from "#/paraglide/messages.js";

export function winningHand(hand: Card[]) {
  const kind = specialWin(hand);
  if (!kind) return null;

  // Keep the actual cards, including wilds. Put the jokers last so a natural
  // match always takes precedence and two spare jokers can form the last pair.
  const sorted = hand.toSorted(
    (a, b) => (a.rank ?? 14) - (b.rank ?? 14) || (a.suit ?? 4) - (b.suit ?? 4),
  );
  if (kind === "sameSuitWins") {
    return { kind, title: m.same_suit_collection(), groups: sorted.map((card) => [card]) };
  }

  const groups: Card[][] = [];
  while (sorted.length) {
    const first = sorted.shift()!;
    const match = sorted.findIndex((other) => cardsEqual(first, other));
    const partner = match === -1 ? sorted.pop()! : sorted.splice(match, 1)[0]!;
    groups.push([first, partner]);
  }
  return { kind, title: m.six_pairs_win(), groups };
}

export type WinningHand = NonNullable<ReturnType<typeof winningHand>>;

export function SpecialWinCards({ hand }: { hand: WinningHand }) {
  const pairs = hand.kind === "sixPairsWins";
  return (
    <div
      className={cn("mx-auto mb-8 grid text-shadow-none", pairs ? "winning-pairs" : "winning-fan")}
      aria-hidden="true"
    >
      {hand.groups.map((group, index) => (
        <div key={index} className="winning-group flex" style={{ "--i": index } as CSSProperties}>
          {group.map((card, i) => (
            <GameCard key={i} card={card} />
          ))}
        </div>
      ))}
    </div>
  );
}
