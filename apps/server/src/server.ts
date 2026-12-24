import { and, eq, lt, notExists } from "drizzle-orm";
import { createAuth } from "@compositions/auth";
import { schema, type Database } from "@compositions/db";
import type { Config } from "./config";
import { createHttp } from "./http";
import { clientAddress, Limits } from "./limits";
import { Lobby } from "./lobby";
import { Sockets, type Connection } from "./sockets";

const cleanupInterval = 60 * 60 * 1000;

async function cleanup(db: Database, lobby: Lobby) {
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

export async function serve(config: Config, db: Database, report: (error: unknown) => void) {
  const auth = createAuth(db, config);
  const limits = new Limits();
  const address = clientAddress(config);
  const lobby = new Lobby(db, limits, report);
  await db.ready();
  await lobby.restore();
  await cleanup(db, lobby);
  const sockets = new Sockets(db, auth, lobby, limits, report);
  const http = createHttp({
    auth,
    config,
    db,
    limits,
    revoke: sockets.revoke,
    releaseGuest: (id) => lobby.releaseGuest(id),
    report,
  });

  // Defer hourly cleanup until there is traffic so it never wakes Postgres on its own.
  let nextCleanup = performance.now() + cleanupInterval;
  let maintenance: Promise<void> | undefined;
  function maintain() {
    const now = performance.now();
    if (now < nextCleanup) return;
    nextCleanup = now + cleanupInterval;
    maintenance = db
      .ready()
      .then(() => cleanup(db, lobby))
      .catch(report);
  }

  const server = Bun.serve<Connection>({
    port: config.PORT,
    development: false,
    fetch(request, server) {
      maintain();
      const ip = address(server.requestIP(request)?.address ?? "unknown", request.headers);
      if (new URL(request.url).pathname === "/ws") {
        if (request.headers.get("origin") !== config.FRONTEND_URL)
          return new Response(null, { status: 403 });
        return sockets.upgrade(server, request, ip);
      }
      return http.fetch(request, { ip });
    },
    websocket: sockets.handlers,
    error(error) {
      report(error);
      return Response.json({ code: "internal_error" }, { status: 500 });
    },
  });
  const heartbeat = setInterval(() => {
    if (!server.pendingWebSockets) return;
    maintain();
    void sockets.heartbeat().catch(report);
  }, 25_000);
  return {
    port: server.port,
    async stop() {
      clearInterval(heartbeat);
      await sockets.shutdown();
      await server.stop(true);
      await maintenance;
    },
  };
}
