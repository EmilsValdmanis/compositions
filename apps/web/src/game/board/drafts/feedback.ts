import type { CardSnapshot, CompositionSnapshot } from "@compositions/protocol";
import { compose } from "@compositions/game";
import { m } from "#/paraglide/messages.js";

export function draftIssue(cards: CardSnapshot[], type?: CompositionSnapshot["type"]) {
  if (cards.length < 3) return m.board_short_group();
  const naturals = cards.filter((card) => !card.isJoker);
  const sameRank = naturals.every((card) => card.rank === naturals[0]?.rank);
  const sameSuit = naturals.every((card) => card.suit === naturals[0]?.suit);
  if (type === "set") return sameRank ? m.board_set_suits() : m.board_set_rank();
  if (type === "run" && !sameSuit) return m.board_run_suit();
  if (sameRank) return m.board_set_suits();
  if (!sameSuit) return m.board_fix_group();
  if (compose(cards, "run")) return m.board_joker_order();
  return m.board_run_gap();
}
