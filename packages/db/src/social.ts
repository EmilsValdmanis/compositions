import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { ClientError, type SocialState, type SocialUser } from "@compositions/protocol";
import type { Database, Transaction } from "./client";
import { friendships as friends, invites, user } from "./schema";

type Presence = (id: string) => Pick<SocialUser, "online" | "activeGame">;
const publicProfile = (t: typeof user) => ({ id: t.id, name: t.name, image: t.image });

// Two batched queries regardless of the number of online friends. Only
// accepted friends get the active game, never requests or invites.
export async function socialStates(db: Database, ids: string[], presence: Presence) {
  const states = new Map<string, SocialState>();
  for (const userId of ids)
    states.set(userId, {
      userId,
      friends: [],
      incomingFriendRequests: [],
      outgoingFriendRequestUserIds: [],
      gameInvites: [],
    });
  if (!ids.length) return states;
  const recipient = alias(user, "recipient");
  const [pairs, offers] = await Promise.all([
    db
      .select({
        id: friends.id,
        sender: publicProfile(user),
        recipient: { id: recipient.id, name: recipient.name, image: recipient.image },
        accepted: friends.accepted,
        createdAt: friends.createdAt,
      })
      .from(friends)
      .innerJoin(user, eq(user.id, friends.senderId))
      .innerJoin(recipient, eq(recipient.id, friends.recipientId))
      .where(or(inArray(friends.senderId, ids), inArray(friends.recipientId, ids)))
      .orderBy(desc(friends.createdAt)),
    db
      .select({ invite: invites, sender: publicProfile(user) })
      .from(invites)
      .innerJoin(user, eq(user.id, invites.senderId))
      .where(and(inArray(invites.recipientId, ids), gt(invites.expiresAt, sql`now()`)))
      .orderBy(desc(invites.createdAt)),
  ]);
  function person(
    { id, name, image }: Pick<typeof user.$inferSelect, "id" | "name" | "image">,
    friend = false,
  ): SocialUser {
    const status = presence(id);
    return {
      id,
      name,
      imageUrl: image ?? "",
      online: status.online,
      ...(friend && status.activeGame ? { activeGame: status.activeGame } : {}),
    };
  }
  for (const { id, sender, recipient, accepted, createdAt } of pairs) {
    const from = states.get(sender.id),
      to = states.get(recipient.id);
    if (accepted) {
      from?.friends.push(person(recipient, true));
      to?.friends.push(person(sender, true));
    } else {
      from?.outgoingFriendRequestUserIds.push(recipient.id);
      to?.incomingFriendRequests.push({
        id,
        user: person(sender),
        createdAt: createdAt.toISOString(),
      });
    }
  }
  for (const { invite, sender } of offers)
    states.get(invite.recipientId)?.gameInvites.push({
      id: invite.id,
      roomCode: invite.roomCode,
      user: person(sender),
      createdAt: invite.createdAt.toISOString(),
      expiresAt: invite.expiresAt.toISOString(),
    });
  for (const state of states.values())
    state.friends.sort(
      (a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id),
    );
  return states;
}

export async function friendIds(db: Database, users: string[]) {
  if (!users.length) return [];
  const rows = await db
    .select({ from: friends.senderId, to: friends.recipientId })
    .from(friends)
    .where(
      and(
        eq(friends.accepted, true),
        or(inArray(friends.senderId, users), inArray(friends.recipientId, users)),
      ),
    );
  const found = new Set<string>();
  for (const { from, to } of rows) {
    if (users.includes(from)) found.add(to);
    if (users.includes(to)) found.add(from);
  }
  return [...found];
}

const uuid = z.uuid();
function validatePair(id: string, other: string) {
  if (!uuid.safeParse(other).success) throw new ClientError("social_user_not_found");
  if (id === other.toLowerCase()) throw new ClientError("friend_request_self");
}

function acceptedPair(id: string, other: string) {
  validatePair(id, other);
  return and(
    eq(friends.accepted, true),
    or(
      and(eq(friends.senderId, id), eq(friends.recipientId, other)),
      and(eq(friends.recipientId, id), eq(friends.senderId, other)),
    ),
  );
}

export async function requireFriend(db: Database | Transaction, userId: string, other: string) {
  const [friend] = await db
    .select({ id: friends.id })
    .from(friends)
    .where(acceptedPair(userId, other));
  if (!friend) throw new ClientError("not_friends");
}

export async function requestFriend(db: Database, senderId: string, recipientId: string) {
  validatePair(senderId, recipientId);
  const [recipient] = await db.select({ id: user.id }).from(user).where(eq(user.id, recipientId));
  if (!recipient) throw new ClientError("social_user_not_found");
  const [request] = await db
    .insert(friends)
    .values({ senderId, recipientId })
    .onConflictDoNothing()
    .returning();
  if (!request) throw new ClientError("friend_relationship_exists");
  return request;
}

export async function respondFriend(
  db: Database,
  recipientId: string,
  id: string,
  accept: boolean,
) {
  if (!uuid.safeParse(id).success) throw new ClientError("friend_request_not_found");
  const change = accept ? db.update(friends).set({ accepted: true }) : db.delete(friends);
  const [row] = await change
    .where(
      and(eq(friends.recipientId, recipientId), eq(friends.id, id), eq(friends.accepted, false)),
    )
    .returning();
  if (!row) throw new ClientError("friend_request_not_found");
  return row.senderId;
}

export async function removeFriend(db: Database, id: string, other: string) {
  const [removed] = await db
    .delete(friends)
    .where(acceptedPair(id, other))
    .returning({ id: friends.id });
  if (!removed) throw new ClientError("not_friends");
}

export async function inviteFriend(
  db: Database,
  senderId: string,
  recipientId: string,
  roomCode: string,
) {
  await requireFriend(db, senderId, recipientId);
  const expiresAt = sql`now() + interval '10 minutes'`;
  const [invite] = await db
    .insert(invites)
    .values({ senderId, recipientId, roomCode, expiresAt })
    .onConflictDoUpdate({
      target: [invites.senderId, invites.recipientId, invites.roomCode],
      set: { id: sql`gen_random_uuid()`, createdAt: sql`now()`, expiresAt },
    })
    .returning();
  return invite!;
}

function validInvite(recipientId: string, id: string) {
  if (!uuid.safeParse(id).success) throw new ClientError("game_invite_not_found");
  return and(
    eq(invites.id, id),
    eq(invites.recipientId, recipientId),
    gt(invites.expiresAt, sql`now()`),
  );
}

export async function getInvite(db: Database, recipientId: string, id: string) {
  const [invite] = await db.select().from(invites).where(validInvite(recipientId, id));
  if (!invite) throw new ClientError("game_invite_not_found");
  return invite;
}

export async function consumeInvite(db: Database | Transaction, recipientId: string, id: string) {
  const [invite] = await db.delete(invites).where(validInvite(recipientId, id)).returning();
  if (!invite) throw new ClientError("game_invite_not_found");
  return invite;
}
