import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GAME_HISTORY_PAGE_SIZE } from "#/stats/queries";
import { requestBackend } from "./backend-request";

import {
  playerProfileSchema,
  playerGameHistorySchema,
  gameHistoryFilterSchema,
} from "@compositions/protocol/http";

export const getPlayerProfile = createServerFn({ method: "GET" })
  .validator(z.uuid())
  .handler(async ({ data: playerId }) => {
    const response = await requestBackend(`/api/players/${encodeURIComponent(playerId)}`);

    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`failed to load player profile: ${response.status}`);
    return playerProfileSchema.parse(await response.json());
  });

export const getPlayerGameHistory = createServerFn({ method: "GET" })
  .validator(
    z.object({
      playerId: z.uuid(),
      page: z.number().int().positive(),
      pageSize: z.number().int().min(1).max(50).default(GAME_HISTORY_PAGE_SIZE),
      mode: gameHistoryFilterSchema.default("all"),
    }),
  )
  .handler(async ({ data }) => {
    const path = `/api/players/${encodeURIComponent(data.playerId)}/games?page=${data.page}&pageSize=${data.pageSize}&mode=${data.mode}`;
    const response = await requestBackend(path);

    if (!response.ok) throw new Error(`failed to load player game history: ${response.status}`);
    return playerGameHistorySchema.parse(await response.json());
  });
