import { z } from "zod";
import { MAX_PLAYERS, card, draft, room, game, mode, socialState, handOrder } from "./snapshots";
export * from "./snapshots";

const index = z.int().nonnegative();
// A draw gives at most 13 cards, with up to 4 exchanges for table jokers.
const group = z.object({ cards: card.array().min(1).max(13) });
const addition = group.extend({ compositionIndex: index, insertIndex: index.optional() });
const reclaim = z.object({ compositionIndex: index, jokerIndex: index, replacementCard: card });
const play = z.object({
  compositions: group.array().max(4),
  additions: addition.array().max(13),
  reclaims: reclaim.array().max(4),
});
const discard = z.object({ cardIndex: index, card });
const deal = z.object({
  dealType: z.enum(["round_robin", "tap"]),
  cutSize: index.optional(),
  order: index.array().max(MAX_PLAYERS).optional(),
});
const drafts = z.object({ compositions: draft.array().max(17) });

export type CompositionDraftRequest = z.infer<typeof group>;
export type CompositionAdditionRequest = z.infer<typeof addition>;
export type JokerReclaimRequest = z.infer<typeof reclaim>;
export type TablePlayRequest = z.infer<typeof play>;
export type DealingChoiceRequest = z.infer<typeof deal>;
export type TurnDraftUpdateRequest = z.infer<typeof drafts>;

const empty = z.object({});
const user = z.object({ userId: z.string() });
const social = {
  send_friend_request: user,
  respond_friend_request: z.object({ requestId: z.string(), accept: z.boolean() }),
  remove_friend: user,
  send_game_invite: user,
  respond_game_invite: z.object({ inviteId: z.string(), accept: z.boolean() }),
  spectate_game: user,
  stop_spectating: empty,
};
export function isSocialAction(action: string | undefined): action is keyof typeof social {
  return action !== undefined && Object.hasOwn(social, action);
}

const acknowledged = {
  ...social,
  play,
  play_and_discard: play.extend(discard.shape),
  discard,
  forfeit_game: empty,
  set_rematch: z.object({ gameId: z.uuid(), ready: z.boolean() }),
  set_next_round_ready: z.object({ gameId: z.uuid(), round: index, ready: z.boolean() }),
  request_end_game: z.object({ kind: z.literal("mutual_end") }),
  vote_end_game: z.object({ proposalId: z.string(), approve: z.boolean() }),
  report_issue: z.object({ description: z.string(), requestAbort: z.boolean() }),
};
export type AcknowledgedAction = keyof typeof acknowledged;
const commands = {
  ...acknowledged,
  connect: z.object({ sessionId: z.string().optional() }),
  create_room: empty,
  join_room: z.object({ roomCode: z.string() }),
  start_game: z.object({ dealerIndex: index, gameMode: mode }),
  choose_dealing: deal,
  set_game_mode: z.object({ gameMode: mode }),
  set_hand_order: z.object({ round: index, order: handOrder }),
  leave_room: empty,
  send_emote: z.object({ emoji: z.string() }),
  draw: z.object({ source: z.enum(["deck", "discard"]) }),
  draft_update: drafts,
};
export type CommandName = keyof typeof commands;
export type CommandData<K extends CommandName> = z.infer<(typeof commands)[K]>;
export type Command = {
  [K in CommandName]: { type: K; data: CommandData<K>; requestId?: string };
}[CommandName];
export type SocialCommand = Extract<Command, { type: keyof typeof social }>;
const envelope = z.object({
  type: z.string().max(64),
  data: z.unknown().optional(),
  requestId: z.string().max(128).optional(),
});
export class ClientError extends Error {
  constructor(
    readonly code: string,
    message = code,
  ) {
    super(message);
  }
}

// Keep the game-specific errors used by the localized client. Other schema
// failures (including malformed envelopes) have one generic response.
function invalidCommand(type: string, path: PropertyKey[]) {
  if (path.includes("card") || path.includes("replacementCard") || path.includes("cards"))
    return "invalid_card";
  if (type === "draft_update") return "invalid_draft";
  switch (path[0]) {
    case "gameMode":
      return "invalid_game_mode";
    case "order":
    case "dealerIndex":
      return "invalid_dealing_order";
    case "cutSize":
      return "invalid_cut_size";
    case "dealType":
      return "invalid_dealing_type";
    case "source":
      return "unknown_draw_source";
    case "kind":
      return "unknown_end_request";
    default:
      return "invalid_data";
  }
}

export function parseCommand(value: unknown): Command {
  const message = envelope.safeParse(value);
  if (!message.success) throw new ClientError("invalid_data");
  const { type, data, requestId } = message.data;
  if (!Object.hasOwn(commands, type)) throw new ClientError("unknown_message_type");
  if (data === undefined) throw new ClientError("missing_data");
  const result = commands[type as CommandName].safeParse(data);
  if (!result.success) throw new ClientError(invalidCommand(type, result.error.issues[0]!.path));
  // The key selected the parser. TypeScript loses that correlation on indexed access.
  return { type, data: result.data, requestId } as Command;
}

const actionResult = z.object({
  requestId: z.string().optional(),
  action: z.string(),
  playerId: z.string(),
  ok: z.boolean(),
});
export type ActionResult = z.infer<typeof actionResult>;

function event<const T extends string, S extends z.ZodType>(type: T, data: S) {
  return z.object({ type: z.literal(type), data });
}
const events = z.discriminatedUnion("type", [
  event("connected", z.object({ sessionId: z.string(), playerId: z.string() })),
  event("room_state", z.object({ room })),
  event(
    "game_state",
    z.object({ room: room.optional(), game: game.nullable(), spectating: z.boolean().optional() }),
  ),
  event(
    "draft_update",
    z.object({
      playerId: z.string(),
      round: index,
      turnNumber: index,
      draftCompositions: draft.array().max(17),
    }),
  ),
  event("action_result", actionResult),
  event("social_state", socialState.partial()),
  event(
    "error",
    z.object({
      code: z.string(),
      message: z.string().optional(),
      action: z.string().optional(),
      requestId: z.string().optional(),
    }),
  ),
  event("spectating_ended", empty.optional()),
  event("left_room", empty.optional()),
]);
export type GameEvent = z.infer<typeof events>;

export function parseGameEvent(payload: unknown): GameEvent | null {
  if (typeof payload !== "string") return null;
  try {
    const parsed = events.safeParse(JSON.parse(payload));
    if (parsed.success) return parsed.data;
    const issue = parsed.error.issues[0];
    if (issue?.code === "invalid_union" && issue.path[0] === "type")
      return { type: "error", data: { code: "unknown_message_type" } };
    return null;
  } catch {
    return null;
  }
}
