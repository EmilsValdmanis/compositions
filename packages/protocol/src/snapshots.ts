import { z } from "zod";
import { drawSource, index, MAX_DRAFT_SIZE } from "./fields";

export const MAX_PLAYERS = 8;

export const PLAYER_EMOTES = [
  "👋",
  "👍",
  "😂",
  "😅",
  "🤔",
  "😮",
  "😡",
  "👀",
  "😭",
  "🔥",
  "❤️",
  "🎉",
] as const;

export const mode = z.enum(["quick", "full"]);
export type GameMode = z.infer<typeof mode>;

export const card = z.union([
  z.object({
    rank: z.int().min(1).max(13),
    suit: z.int().min(0).max(3),
    isJoker: z.literal(false).optional(),
  }),
  z.object({ isJoker: z.literal(true), rank: z.never().optional(), suit: z.never().optional() }),
]);
export type CardSnapshot = z.infer<typeof card>;

export const composition = z.object({
  type: z.enum(["set", "run"]),
  cards: card.array(),
  jokerRepresentations: z.record(z.string(), card.array()).optional(),
  points: index,
  complete: z.boolean(),
});
export type CompositionSnapshot = z.infer<typeof composition>;

const cardActivity = z.object({ kind: z.string(), playerId: z.string() });
export type CardActivitySnapshot = z.infer<typeof cardActivity>;
const compositionActivity = z.object({
  tableIndex: index,
  kind: z.string().optional(),
  playerId: z.string().optional(),
  cardActivities: z.record(z.string(), cardActivity).optional(),
});
export type CompositionActivitySnapshot = z.infer<typeof compositionActivity>;

export const draft = z.object({
  id: z.string().max(256),
  tableIndex: index.optional(),
  insertIndex: index.optional(),
  cardPlacements: z
    .array(z.object({ insertIndex: index.optional(), reclaimJokerIndex: index.optional() }))
    .max(MAX_DRAFT_SIZE)
    .optional(),
  cards: card.array().max(MAX_DRAFT_SIZE),
});
export type DraftCompositionSnapshot = z.infer<typeof draft>;

export const turnActivity = z.object({
  playerId: z.string(),
  round: index,
  turnNumber: index,
  drawSource: drawSource.optional(),
  baselineCompositions: composition.array().optional(),
  draftCompositions: draft.array().optional(),
  compositionActivities: compositionActivity.array().optional(),
});
export type TurnActivitySnapshot = z.infer<typeof turnActivity>;

const playerState = z.object({
  playerId: z.string(),
  handCount: index,
  hand: card.array().optional(),
  totalPoints: index,
  pointsGained: z.int(),
  unadjustedTotalPoints: index.optional(),
  hasOpened: z.boolean(),
  forfeited: z.boolean().optional(),
});
export type PlayerStateSnapshot = z.infer<typeof playerState>;

export const turn = z.object({
  number: index,
  playerIndex: index,
  playerId: z.string().optional(),
  hasDrawn: z.boolean(),
  mustUseDiscardDraw: z.boolean(),
});
export type TurnSnapshot = z.infer<typeof turn>;

export const game = z.object({
  gameMode: mode.optional(),
  phase: z.int().min(0).max(3),
  round: index,
  dealerIndex: index,
  roundWinnerIndex: z.int(),
  turn,
  players: playerState.array().max(MAX_PLAYERS),
  hand: card.array(),
  drawPileCount: index,
  discardPile: card.array(),
  activeCompositions: composition.array(),
  turnActivity: turnActivity.optional(),
});
export type GameSnapshot = z.infer<typeof game>;

export function isFinishedGame(game: GameSnapshot) {
  return game.phase === 2 || game.phase === 3;
}

export const player = z.object({
  playerId: z.string(),
  userId: z.string().optional(),
  name: z.string(),
  imageUrl: z.string().optional(),
  connected: z.boolean(),
  seat: index,
  isHost: z.boolean(),
  isGuest: z.boolean().optional(),
  canReconnect: z.boolean(),
  forfeited: z.boolean().optional(),
  activeEmote: z.object({ id: z.string(), emoji: z.string(), expiresAt: z.string() }).optional(),
});
export type PlayerSnapshot = z.infer<typeof player>;
export const endProposal = z.object({
  id: z.string(),
  kind: z.enum(["mutual_end", "technical_abort"]),
  proposerPlayerId: z.string(),
  description: z.string().optional(),
  eligiblePlayerIds: z.string().array(),
  agreedPlayerIds: z.string().array(),
  expiresAt: z.string(),
});
export type EndGameProposalSnapshot = z.infer<typeof endProposal>;
export const conclusion = z.object({
  kind: z.enum(["forfeit", "mutual_end", "technical_abort"]),
  winnerPlayerId: z.string().optional(),
  reportId: z.string().optional(),
});
export type GameConclusionSnapshot = z.infer<typeof conclusion>;
export const dealChoice = z.object({
  dealerIndex: index,
  chooserIndex: index,
  chooserPlayerId: z.string(),
  fromVote: z.boolean().optional(),
});
export type PendingDealChoiceSnapshot = z.infer<typeof dealChoice>;
export const rematch = z.object({
  gameId: z.uuid(),
  gameMode: mode,
  dealerIndex: index,
  readyPlayerIds: z.string().array().max(MAX_PLAYERS),
});
export type RematchSnapshot = z.infer<typeof rematch>;
export const nextRoundOffer = z.object({
  gameId: z.uuid(),
  round: index,
  readyPlayerIds: rematch.shape.readyPlayerIds,
});
export const handOrder = z.string().max(12).array().max(13);
export const sessionWins = z.record(z.uuid(), index);

export const room = z.object({
  code: z.string(),
  phase: z.enum(["lobby", "in_progress", "round_over", "game_over"]),
  gameMode: mode.optional(),
  hostPlayerId: z.string(),
  dealerIndex: index.optional(),
  pendingDealChoice: dealChoice.optional(),
  rematch: rematch.optional(),
  sessionWins: sessionWins.optional(),
  nextRound: nextRoundOffer.optional(),
  endProposal: endProposal.optional(),
  conclusion: conclusion.optional(),
  spectatorCount: index.optional(),
  players: player.array().max(MAX_PLAYERS),
});
export type RoomSnapshot = z.infer<typeof room>;

const socialUser = z.object({
  id: z.string(),
  name: z.string(),
  imageUrl: z.string().optional(),
  online: z.boolean(),
  activeGame: z.object({ startedAt: z.string() }).optional(),
});
export type SocialUser = z.infer<typeof socialUser>;
const friendRequest = z.object({ id: z.string(), user: socialUser, createdAt: z.string() });
export type FriendRequest = z.infer<typeof friendRequest>;
const invite = friendRequest.extend({ roomCode: z.string(), expiresAt: z.string() });
export type GameInvite = z.infer<typeof invite>;
export const socialState = z.object({
  userId: z.string(),
  friends: socialUser.array(),
  incomingFriendRequests: friendRequest.array(),
  outgoingFriendRequestUserIds: z.string().array(),
  gameInvites: invite.array(),
});
export type SocialState = z.infer<typeof socialState>;

export function emptySocialState(userId: string): SocialState {
  return {
    userId,
    friends: [],
    incomingFriendRequests: [],
    outgoingFriendRequestUserIds: [],
    gameInvites: [],
  };
}
