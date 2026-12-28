export function findPlayerAnchor(board: HTMLElement, playerId: string) {
  return Array.from(board.querySelectorAll<HTMLElement>("[data-card-motion-player]")).find(
    (element) => element.dataset.cardMotionPlayer === playerId,
  );
}

export function findPileAnchor(board: HTMLElement, pile: "deck" | "discard") {
  return board.querySelector<HTMLElement>(`[data-card-motion-source="${pile}"]`);
}

export function findHandCard(container: HTMLElement, handKey: string) {
  return container.querySelector<HTMLElement>(`[data-hand-key="${handKey}"] [data-game-card]`);
}

export function findDiscardCard(board: HTMLElement) {
  return board.querySelector<HTMLElement>('[data-card-motion-source="discard"] [data-game-card]');
}
