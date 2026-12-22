import { rankLabel } from "#/components/game/card";
import type { DisplayCard } from "./card";
import { m } from "#/paraglide/messages.js";

const suitNames: Record<number, () => string> = {
  0: m.card_hearts,
  1: m.card_diamonds,
  2: m.card_clubs,
  3: m.card_spades,
};

export function cardName(card: DisplayCard) {
  if (card.isJoker) {
    return m.joker();
  }

  const rank = rankLabel(card.rank) ?? m.unknown();
  const suit = suitNames[card.suit ?? -1]?.() ?? m.unknown();
  return m.card_name({ rank, suit });
}

export {
  draftCompositionPointTotal,
  isCompleteDraftComposition,
  isValidDraftComposition,
  jokerReclaimPointValue,
} from "@compositions/game";
