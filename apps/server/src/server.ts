import { createAuth } from "@compositions/auth";
import type { Database } from "@compositions/db";
import type { Config } from "./config";
import { createHttp } from "./http";
import { clientAddress } from "./client-address";
import { Limits } from "./limits";
import { Lobby } from "./lobby";
import { Sockets, type Connection } from "./sockets";
import { cleanup } from "./maintenance";

const cleanupInterval = 60 * 60 * 1000;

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
