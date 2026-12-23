import {
  ClientError,
  type Command,
  type CommandData,
  type TablePlayRequest,
} from "@compositions/protocol";
import { cardsEqual, specialWin } from "./cards";
import { canTakeDiscard } from "./discard";
import { advanceTurn, finishRound, recycle } from "./round";
import { inProgress, type State, type Player } from "./state";
import { planPlay } from "./table";

export type Move = Extract<Command, { type: "draw" | "play" | "play_and_discard" | "discard" }>;

// Only a successful command publishes the new state. In particular a rejected
// final discard cannot partially commit a play, counters, or joker reclaims.
export function move(state: State, playerId: string, command: Move): State {
  if (state.phase !== inProgress) throw new ClientError("game_not_in_progress");
  if (state.players[state.turn.playerIndex]?.id !== playerId)
    throw new ClientError("not_your_turn");
  const game = structuredClone(state);
  const player = game.players[game.turn.playerIndex]!;
  if (command.type === "draw") {
    draw(game, player, command.data.source);
  } else {
    if (!game.turn.hasDrawn) throw new ClientError("not_drawn");
    if (command.type !== "discard") play(game, player, command.data);
    if (command.type !== "play") discard(game, player, command.data);
  }
  return game;
}

function draw(game: State, player: Player, source: CommandData<"draw">["source"]) {
  if (game.turn.hasDrawn) throw new ClientError("already_drew");
  if (source === "deck") {
    recycle(game);
    const card = game.drawPile.shift();
    if (!card) throw new ClientError("invalid_card");
    player.hand.push(card);
    player.statistics.cardsDrawnFromDeck++;
  } else {
    const top = game.discardPile[0];
    if (!top || !canTakeDiscard(player.hand, top, game.activeCompositions, player.hasOpened))
      throw new ClientError("cannot_take_discard");
    game.discardPile.shift();
    player.hand.push(top);
    game.turn.discardDrawCard = top;
    game.turn.mustUseDiscardDraw = true;
    player.statistics.cardsDrawnFromDiscard++;
  }
  game.turn.hasDrawn = true;
}

function play(game: State, player: Player, request: TablePlayRequest) {
  const result = planPlay(
    player.hand,
    game.activeCompositions,
    player.hasOpened,
    request,
    game.turn.discardDrawCard,
  );
  const stats = player.statistics;
  stats.compositionsCreated += result.created.length;
  stats.additionsDone += request.additions.length;
  stats.jokersReclaimed += request.reclaims.length;
  stats.cardsPlayed += result.played.length;
  stats.jokersPlayed += result.played.filter((c) => c.isJoker).length;
  for (const group of result.created) stats[group.type === "set" ? "setsCreated" : "runsCreated"]++;
  if (!player.hasOpened) {
    stats.roundsOpened++;
    stats.fastestOpeningTurn = Math.min(stats.fastestOpeningTurn || Infinity, game.turn.number);
  }
  game.activeCompositions = result.table;
  player.hand = result.hand;
  player.hasOpened = true;
  delete game.turn.discardDrawCard;
  game.turn.mustUseDiscardDraw = false;
}

function discard(game: State, player: Player, { cardIndex, card }: CommandData<"discard">) {
  if (game.turn.mustUseDiscardDraw) throw new ClientError("use_drawn_discard");
  const expected = player.hand[cardIndex];
  if (!expected || !cardsEqual(expected, card))
    cardIndex = player.hand.findIndex((value) => cardsEqual(value, card));
  if (cardIndex < 0) throw new ClientError("cards_not_in_hand");
  const [discarded] = player.hand.splice(cardIndex, 1);
  game.activeCompositions = game.activeCompositions.filter((group) => {
    if (!group.complete) return true;
    game.discardPile.unshift(...group.cards);
    player.statistics.compositionsCompleted++;
    player.statistics[group.type === "set" ? "setsCompleted" : "runsCompleted"]++;
    return false;
  });
  game.discardPile.unshift(discarded!);
  player.statistics.turnsTaken++;
  player.statistics.cardsDiscarded++;
  if (!player.hand.length || specialWin(player.hand)) finishRound(game, game.turn.playerIndex);
  else advanceTurn(game);
}
