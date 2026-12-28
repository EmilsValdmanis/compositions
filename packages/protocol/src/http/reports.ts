import { card } from "../snapshots";
import { z } from "zod";
import { paginationFields } from "./pagination";

const bugReportBaseSchema = z.object({
  id: z.uuid(),
  roomCode: z.string().min(1),
  reporterPlayerId: z.string().min(1),
  description: z.string().min(1),
  round: z.number().int().positive(),
  turn: z.number().int().positive(),
  requestedAbort: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const adminBugReportSummarySchema = bugReportBaseSchema;
export type AdminBugReportSummary = z.infer<typeof adminBugReportSummarySchema>;

export const adminBugReportPageSchema = z.object({
  reports: z.array(adminBugReportSummarySchema),
  ...paginationFields,
});
export type AdminBugReportPage = z.infer<typeof adminBugReportPageSchema>;

export const adminBugReportDetailSchema = bugReportBaseSchema.extend({
  reporterUserId: z.uuid().optional(),
  gameState: z.json(),
});
export type AdminBugReportDetail = z.infer<typeof adminBugReportDetailSchema>;

export const persistedCardSchema = card;
export const persistedGameStateSchema = z.looseObject({
  version: z.number().int().positive(),
  gameMode: z.enum(["full", "quick"]).optional(),
  players: z.array(
    z.looseObject({
      id: z.string().min(1),
      hand: z.array(persistedCardSchema),
      totalPoints: z.number().int(),
      pointsGained: z.number().int(),
      unadjustedTotalPoints: z.number().int().optional(),
      hasOpened: z.boolean(),
      forfeited: z.boolean().optional(),
    }),
  ),
  activeCompositions: z.array(
    z.looseObject({
      variant: z.string(),
      cards: z.array(persistedCardSchema),
    }),
  ),
  drawPile: z.array(persistedCardSchema),
  discardPile: z.array(persistedCardSchema),
  maxPlayers: z.number().int().positive(),
  phase: z.number().int().min(0).max(3),
  round: z.number().int().positive(),
  dealerIndex: z.number().int().nonnegative(),
  turn: z.looseObject({
    number: z.number().int().positive(),
    playerIndex: z.number().int().nonnegative(),
    hasDrawn: z.boolean(),
    mustUseDiscardDraw: z.boolean(),
    discardDrawCard: persistedCardSchema.optional(),
  }),
  roundWinnerIndex: z.number().int(),
});
export type PersistedGameState = z.infer<typeof persistedGameStateSchema>;
