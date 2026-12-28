import { and, eq, lt, notExists } from "drizzle-orm";
import { schema, type Database } from "@compositions/db";
import type { Lobby } from "./lobby";

export async function cleanup(db: Database, lobby: Lobby) {
  const now = new Date();
  for (const table of [schema.session, schema.verification, schema.invites]) {
    await db.delete(table).where(lt(table.expiresAt, now));
  }
  await lobby.releaseExpiredGuests();
  // Preserve the opponents and results of completed games. Give new guest
  // creation time to finish writing its first session.
  const { user, session, results } = schema;
  await db
    .delete(user)
    .where(
      and(
        eq(user.isAnonymous, true),
        lt(user.createdAt, new Date(now.getTime() - 86400000)),
        notExists(db.select({ id: session.id }).from(session).where(eq(session.userId, user.id))),
        notExists(
          db.select({ id: results.userId }).from(results).where(eq(results.userId, user.id)),
        ),
      ),
    );
}
