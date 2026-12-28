import { useState } from "react";
import { inferCompletedCompositionCollection } from "#/game/board/motion/card-transfer-state";
import type { GameSnapshot } from "@compositions/protocol";

type RoundResultsTransition = {
  currentGame: GameSnapshot | null;
  isSpectating: boolean;
  waitingForCollection: { game: GameSnapshot; isSpectating: boolean } | null;
};

export function useRoundResultsTransition(
  resultGame: GameSnapshot | null,
  currentGame: GameSnapshot | null,
  isSpectating: boolean,
) {
  const [transition, setTransition] = useState<RoundResultsTransition>({
    currentGame,
    isSpectating,
    waitingForCollection: null,
  });

  if (
    transition.currentGame !== currentGame ||
    transition.isSpectating !== isSpectating ||
    (!resultGame && transition.waitingForCollection)
  ) {
    let waitingForCollection = resultGame ? transition.waitingForCollection : null;
    if (
      !waitingForCollection &&
      resultGame === currentGame &&
      currentGame &&
      transition.currentGame &&
      inferCompletedCompositionCollection(transition.currentGame, currentGame)
    ) {
      waitingForCollection = { game: currentGame, isSpectating: transition.isSpectating };
    }

    setTransition({ currentGame, isSpectating, waitingForCollection });
  }

  function settleCollection(game: GameSnapshot) {
    setTransition((current) =>
      current.waitingForCollection?.game === game
        ? { ...current, waitingForCollection: null }
        : current,
    );
  }

  return { collection: transition.waitingForCollection, settleCollection };
}
