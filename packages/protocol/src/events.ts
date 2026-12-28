import { z } from "zod";
import { draft, room, game, socialState } from "./snapshots";
import { empty, index, MAX_DRAFT_SIZE } from "./fields";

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
      draftCompositions: draft.array().max(MAX_DRAFT_SIZE),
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
