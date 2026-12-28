import {
  activeSeat,
  endWithoutWinner,
  forfeit,
  gameOver,
  inProgress,
  move,
  nextRound,
  reportSnapshot,
  roundOver,
  startGame,
} from "@compositions/game";
import {
  MAX_PLAYERS,
  ClientError,
  PLAYER_EMOTES,
  type Command,
  type SocialCommand,
  type GameMode,
} from "@compositions/protocol";
import type { schema } from "@compositions/db";
import { baseline, preview, submitted } from "./activity";
import { remaining, type Match, type Online, type Room, type Seat } from "./room";

const cooldown = 30_000;
const proposalLifetime = 90_000;
const emotes = new Set<string>(PLAYER_EMOTES);

export type RoomCommand = Exclude<
  Command,
  SocialCommand | { type: "connect" | "create_room" | "join_room" }
>;
export type Report = typeof schema.reports.$inferInsert;

export function join(room: Room, seat: Seat): Room {
  if (room.pending) throw new ClientError("game_starting");
  if (room.match) throw new ClientError("game_already_started");
  if (room.players.length >= MAX_PLAYERS) throw new ClientError("room_full");
  return { ...room, rematch: undefined, sessionWins: undefined, players: [...room.players, seat] };
}

function requestDeal(
  room: Room,
  online: Online,
  start?: { dealerIndex: number; gameMode: GameMode },
) {
  const first = start ?? room.rematch;
  if (first && room.match) throw new ClientError("game_already_started");
  if (first && room.players.length < 2) throw new ClientError("not_enough_players");
  if (first?.gameMode === "full" && room.players.some((p) => p.isGuest))
    throw new ClientError("guest_quick_only");
  if (!remaining(room).every((p) => online(p.userId)))
    throw new ClientError("players_disconnected");
  if (room.pending) throw new ClientError("deal_choice_pending");
  const game = room.match?.game;
  const dealerIndex = game ? activeSeat(game.players, game.dealerIndex) : first!.dealerIndex;
  if (!room.players[dealerIndex]) throw new ClientError("invalid_dealing_order");
  const count = room.players.length;
  const chooserIndex = game
    ? activeSeat(game.players, dealerIndex, -1)
    : (dealerIndex + count - 1) % count;
  delete room.rematch;
  room.pending = {
    dealerIndex,
    chooserIndex,
    chooserPlayerId: room.players[chooserIndex]!.playerId,
    gameMode: game?.gameMode ?? first!.gameMode,
    fromVote: !start,
  };
}

function requireMatch(room: Room): Match {
  if (!room.match) throw new ClientError("game_not_in_progress");
  return room.match;
}

function propose(
  room: Room,
  playerId: string,
  now: number,
  problem?: { description: string; reportId: string },
) {
  requireMatch(room);
  if (room.proposal) throw new ClientError("end_request_active");
  if ((room.cooldownUntil ?? 0) > now) throw new ClientError("end_request_cooldown");
  room.proposal = {
    id: crypto.randomUUID(),
    kind: problem ? "technical_abort" : "mutual_end",
    proposerPlayerId: playerId,
    ...problem,
    eligiblePlayerIds: remaining(room).map((p) => p.playerId),
    agreedPlayerIds: [playerId],
    expiresAt: new Date(now + proposalLifetime).toISOString(),
  };
}

function resolveVote(room: Room) {
  const vote = room.proposal;
  if (!vote || !vote.eligiblePlayerIds.every((id) => vote.agreedPlayerIds.includes(id))) return;
  const match = requireMatch(room);
  match.game = endWithoutWinner(match.game);
  delete match.activity;
  room.conclusion = { kind: vote.kind, reportId: vote.reportId };
  delete room.proposal;
  delete room.pending;
}

function withdraw(room: Room, id: string) {
  const match = requireMatch(room);
  match.game = forfeit(match.game, id);
  delete room.pending;
  delete match.readyPlayerIds;
  delete match.activity;
  if (room.hostPlayerId === id) room.hostPlayerId = remaining(room)[0]!.playerId;
  const proposal = room.proposal;
  if (match.game.phase === gameOver) {
    room.conclusion = {
      kind: "forfeit",
      winnerPlayerId: match.game.players[match.game.roundWinnerIndex]!.id,
    };
    delete room.proposal;
  } else if (proposal) {
    if (proposal.proposerPlayerId === id) delete room.proposal;
    else {
      room.proposal = {
        ...proposal,
        eligiblePlayerIds: proposal.eligiblePlayerIds.filter((p) => p !== id),
        agreedPlayerIds: proposal.agreedPlayerIds.filter((p) => p !== id),
      };
      resolveVote(room);
    }
  }
}

// Work against a private candidate. The caller publishes this room only after
// the database has committed its revision, report and any game results.
export function transition(
  current: Room,
  actor: Seat,
  cmd: RoomCommand,
  online: Online,
  now = Date.now(),
) {
  const { playerId, userId } = actor;
  if (!remaining(current).some((p) => p.playerId === playerId))
    throw new ClientError("player_inactive");
  const room: Room = { ...current, match: current.match && { ...current.match } };
  let report: Report | undefined;
  const expiry = room.proposal && Date.parse(room.proposal.expiresAt);
  if (expiry !== undefined && expiry <= now) {
    delete room.proposal;
    room.cooldownUntil = expiry + cooldown;
  }
  switch (cmd.type) {
    case "leave_room": {
      if (room.match) throw new ClientError("lobby_only_leave");
      room.players = room.players.filter((p) => p.playerId !== playerId);
      if (room.hostPlayerId === playerId && room.players[0])
        room.hostPlayerId = room.players[0].playerId;
      // The chooser and dealer positions referred to the old seat order.
      delete room.pending;
      delete room.rematch;
      delete room.sessionWins;
      break;
    }
    case "set_rematch": {
      const offer = room.rematch;
      if (!offer || cmd.data.gameId !== offer.gameId) throw new ClientError("rematch_expired");
      // A retry is idempotent and can never toggle another player's vote.
      const ready = new Set(offer.readyPlayerIds);
      if (cmd.data.ready) ready.add(playerId);
      else ready.delete(playerId);
      if (room.players.every((p) => ready.has(p.playerId))) {
        // The host has consented too. Use the normal cut and deal flow,
        // with the next clockwise player as dealer.
        requestDeal(room, online);
      } else room.rematch = { ...offer, readyPlayerIds: [...ready] };
      break;
    }
    case "set_game_mode":
      if (room.hostPlayerId !== playerId) throw new ClientError("host_only_start");
      if (room.match || room.pending) throw new ClientError("game_already_started");
      if (cmd.data.gameMode === "full" && room.players.some((p) => p.isGuest))
        throw new ClientError("guest_quick_only");
      room.lobbyMode = cmd.data.gameMode;
      break;
    case "start_game":
      if (room.hostPlayerId !== playerId) throw new ClientError("host_only_start");
      // A quick click on Start may still carry the previous mode while the
      // host's change is being broadcast. Never deal a different game.
      if (
        room.lobbyMode &&
        room.lobbyMode !== cmd.data.gameMode &&
        !room.players.some((p) => p.isGuest)
      )
        throw new ClientError("room_changed");
      requestDeal(room, online, cmd.data);
      delete room.sessionWins;
      break;
    case "set_next_round_ready": {
      const match = room.match;
      if (
        !match ||
        match.id !== cmd.data.gameId ||
        match.game.round !== cmd.data.round ||
        match.game.phase !== roundOver ||
        room.pending
      )
        throw new ClientError("cannot_start_next_round");
      const ready = new Set(match.readyPlayerIds);
      if (cmd.data.ready) ready.add(playerId);
      else ready.delete(playerId);
      if (remaining(room).every((p) => ready.has(p.playerId))) {
        requestDeal(room, online);
        delete match.readyPlayerIds;
      } else match.readyPlayerIds = [...ready];
      break;
    }
    case "choose_dealing": {
      const choice = room.pending;
      if (!choice) throw new ClientError("no_deal_choice");
      if (choice.chooserPlayerId !== playerId) throw new ClientError("deal_chooser_only");
      if (room.match) {
        room.match.game = nextRound(room.match.game, cmd.data);
        delete room.match.activity;
        delete room.match.handOrders;
      } else {
        const game = startGame(
          room.players.map((p) => p.playerId),
          choice.gameMode,
          choice.dealerIndex,
          cmd.data,
        );
        room.match = { id: crypto.randomUUID(), startedAt: now, playtimeMs: 0, game };
      }
      delete room.pending;
      break;
    }
    case "send_emote": {
      const { emoji } = cmd.data;
      if (!emotes.has(emoji)) throw new ClientError("unknown_emote");
      const activeEmote = {
        id: crypto.randomUUID(),
        emoji,
        expiresAt: new Date(now + 4000).toISOString(),
      };
      room.players = room.players.map((p) => (p.playerId === playerId ? { ...p, activeEmote } : p));
      break;
    }
    case "forfeit_game":
      withdraw(room, playerId);
      break;
    case "request_end_game":
      propose(room, playerId, now);
      break;
    case "report_issue": {
      const { game } = requireMatch(room);
      if ((room.reportCooldowns[playerId] ?? 0) > now) throw new ClientError("rate_limit_exceeded");
      const description = cmd.data.description.trim();
      if (!description) throw new ClientError("problem_required");
      if (Array.from(description).length > 500) throw new ClientError("problem_too_long");
      const id = crypto.randomUUID();
      if (cmd.data.requestAbort) propose(room, playerId, now, { description, reportId: id });
      room.reportCooldowns = { ...room.reportCooldowns, [playerId]: now + cooldown };
      report = {
        id,
        roomCode: room.code,
        reporterPlayerId: playerId,
        reporterUserId: userId,
        description,
        requestedAbort: cmd.data.requestAbort,
        round: game.round,
        turn: game.turn.number,
        gameState: reportSnapshot(game),
        createdAt: new Date(now),
      };
      break;
    }
    case "vote_end_game": {
      const proposal = room.proposal;
      if (!proposal || proposal.id !== cmd.data.proposalId.trim())
        throw new ClientError("end_request_not_found");
      if (!proposal.eligiblePlayerIds.includes(playerId)) throw new ClientError("vote_ineligible");
      if (!cmd.data.approve) {
        delete room.proposal;
        room.cooldownUntil = now + cooldown;
      } else {
        room.proposal = {
          ...proposal,
          agreedPlayerIds: proposal.eligiblePlayerIds.filter(
            (id) => id === playerId || proposal.agreedPlayerIds.includes(id),
          ),
        };
        resolveVote(room);
      }
      break;
    }
    case "set_hand_order": {
      const match = room.match;
      if (match?.game.phase === inProgress && match.game.round === cmd.data.round)
        match.handOrders = { ...match.handOrders, [playerId]: cmd.data.order };
      break;
    }
    case "draft_update": {
      const match = requireMatch(room);
      match.activity = preview(match, playerId, cmd.data);
      break;
    }
    case "draw":
    case "play":
    case "play_and_discard":
    case "discard": {
      const match = requireMatch(room);
      const before = match.game;
      match.game = move(before, playerId, cmd);
      if (cmd.type === "draw")
        match.activity = { ...baseline(match.game, playerId), drawSource: cmd.data.source };
      else if (cmd.type === "play")
        match.activity = submitted(
          before,
          match.game,
          match.activity ?? baseline(before, playerId),
          cmd.data,
        );
      else delete match.activity;
      break;
    }
  }
  return { room, report };
}
