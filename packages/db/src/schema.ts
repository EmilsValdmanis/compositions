import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  customType,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { reportSnapshot, Statistics } from "@compositions/game";
import type { GameMode } from "@compositions/protocol";

import type { Career } from "./statistics";
import { ratingRules } from "./rating";

// Bun SQL encodes objects natively for prepared JSONB parameters. Using
// Drizzle's string encoder here would store a JSON string inside JSONB.
const jsonb = customType<{ data: unknown }>({ dataType: () => "jsonb" });
const id = () => uuid().defaultRandom().primaryKey();
const time = () => timestamp({ withTimezone: true });
const created = () => time().notNull().defaultNow();
const timestamps = () => ({ createdAt: created(), updatedAt: created() });

const userColumns = () => ({
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().default(false).notNull(),
  image: text(),
  isAdmin: boolean().default(false).notNull(),
  isAnonymous: boolean().default(false).notNull(),
  ...timestamps(),
});

// Better Auth selects and returns every mapped column. Use this projection
// until the next deployment drops onboarding_version from the database.
export const authUserTable = () => pgTable("users", userColumns());

export const user = pgTable(
  "users",
  { ...userColumns(), onboardingVersion: integer().default(0).notNull() },
  (t) => [check("onboarding_nonnegative", sql`${t.onboardingVersion} >= 0`)],
);

const userId = () =>
  uuid()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "sessions",
  {
    id: id(),
    token: text().notNull().unique(),
    expiresAt: time().notNull(),
    userId: userId(),
    ipAddress: text(),
    userAgent: text(),
    ...timestamps(),
  },
  (t) => [index().on(t.userId), index().on(t.expiresAt)],
);

export const account = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: userId(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    scope: text(),
    password: text(),
    accessTokenExpiresAt: time(),
    refreshTokenExpiresAt: time(),
    ...timestamps(),
  },
  (t) => [uniqueIndex().on(t.providerId, t.accountId), index().on(t.userId)],
);

export const verification = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: time().notNull(),
    ...timestamps(),
  },
  (t) => [index().on(t.identifier), index().on(t.expiresAt)],
);

// One row per unordered pair, including pending requests. Accepting a
// request is a single guarded update and opposite requests cannot race.
export const friendships = pgTable(
  "friendships",
  {
    id: id(),
    senderId: userId(),
    recipientId: userId(),
    accepted: boolean().notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    check("different_friends", sql`${t.senderId} <> ${t.recipientId}`),
    uniqueIndex("friend_pair").on(
      sql`least(${t.senderId},${t.recipientId})`,
      sql`greatest(${t.senderId},${t.recipientId})`,
    ),
    index().on(t.senderId),
    index().on(t.recipientId),
  ],
);
export const invites = pgTable(
  "game_invites",
  {
    id: id(),
    senderId: userId(),
    recipientId: userId(),
    roomCode: text().notNull(),
    createdAt: created(),
    expiresAt: time().notNull(),
  },
  (t) => [
    check("different_invite_users", sql`${t.senderId} <> ${t.recipientId}`),
    check("valid_expiry", sql`${t.expiresAt} > ${t.createdAt}`),
    uniqueIndex().on(t.senderId, t.recipientId, t.roomCode),
    index().on(t.recipientId, t.expiresAt),
    index().on(t.expiresAt),
  ],
);

// Always validate persisted state with the lobby schema before restoring it.
export const rooms = pgTable("rooms", {
  code: text().primaryKey(),
  state: jsonb().$type<unknown>().notNull(),
  revision: integer().default(1).notNull(),
});

export const reports = pgTable(
  "game_bug_reports",
  {
    id: id(),
    roomCode: text().notNull(),
    reporterPlayerId: text().notNull(),
    reporterUserId: uuid().references(() => user.id, { onDelete: "set null" }),
    description: text().notNull(),
    gameState: jsonb().$type<ReturnType<typeof reportSnapshot>>().notNull(),
    round: integer().notNull(),
    turn: integer().notNull(),
    requestedAbort: boolean().notNull(),
    createdAt: created(),
    completedAt: time(),
  },
  (t) => [
    check(
      "valid_description",
      sql`btrim(${t.description}) <> '' and char_length(${t.description}) <= 500`,
    ),
    index("open_reports")
      .on(t.createdAt.desc())
      .where(sql`${t.completedAt} is null`),
    index().on(t.createdAt),
    index().on(t.completedAt),
  ],
);

export const statuses = [
  "in_progress",
  "completed",
  "forfeit",
  "mutual_end",
  "technical_abort",
  "abandoned",
] as const;
export type Status = (typeof statuses)[number];
const gameMode = () => text().$type<GameMode>().notNull();
export const games = pgTable(
  "games",
  {
    id: id(),
    roomCode: text().notNull(),
    status: text({ enum: statuses }).notNull(),
    gameMode: gameMode(),
    roundsPlayed: integer().notNull(),
    playerCount: integer().notNull(),
    startedAt: time().notNull(),
    completedAt: time(),
    playtimeSeconds: integer().notNull(),
  },
  (t) => [
    index().on(t.startedAt),
    index().on(t.completedAt.desc()),
    check("valid_players", sql`${t.playerCount} between 2 and 8`),
    check("valid_game_mode", sql`${t.gameMode} in ('quick','full')`),
    check("valid_game_progress", sql`(${t.status}='in_progress') = (${t.completedAt} is null)`),
  ],
);

const gameId = () =>
  uuid()
    .notNull()
    .references(() => games.id, { onDelete: "cascade" });
export const results = pgTable(
  "game_results",
  {
    gameId: gameId(),
    userId: userId(),
    placement: integer(),
    forfeited: boolean().notNull(),
    totalPoints: integer().notNull(),
    statistics: jsonb().$type<Statistics>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] }), index().on(t.userId, t.gameId)],
);

export const careers = pgTable(
  "player_statistics",
  {
    userId: userId(),
    gameMode: gameMode(),
    totals: jsonb().$type<Career>().notNull(),
    rating: integer().notNull().default(ratingRules.initial),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.gameMode] }),
    check("valid_rating", sql`${t.rating}>=0`),
  ],
);

export const ratingChanges = pgTable(
  "game_rating_changes",
  {
    gameId: gameId(),
    userId: userId(),
    ratingBefore: integer().notNull(),
    ratingAfter: integer().notNull(),
    rulesVersion: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] })],
);
