import { lt } from "drizzle-orm";
import { createAuth } from "@compositions/auth";
import { schema, type Database } from "@compositions/db";
import type { Config } from "./config";
import { createHttp } from "./http";
import { clientAddress, Limits } from "./limits";
import { Lobby } from "./lobby";
import { Sockets, type Connection } from "./sockets";

async function cleanup(db: Database) {
  const now = new Date();
  for (const table of [schema.session, schema.verification, schema.invites]) {
    await db.delete(table).where(lt(table.expiresAt, now));
  }
}

export async function serve(config: Config, db: Database, report: (error: unknown) => void) {
  const auth = createAuth(db, config);
  const limits = new Limits();
  const address = clientAddress(config);
  const lobby = new Lobby(db, limits, report);
  await Promise.all([lobby.restore(), cleanup(db)]);
  const sockets = new Sockets(db, auth, lobby, limits, report);
  const http = createHttp({ auth, config, db, limits, revoke: sockets.revoke, report });
  const server = Bun.serve<Connection>({
    port: config.PORT,
    development: false,
    fetch(request, server) {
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
  const heartbeat = setInterval(() => void sockets.heartbeat().catch(report), 25_000);
  const maintenance = setInterval(() => void cleanup(db).catch(report), 60 * 60 * 1000);
  return {
    port: server.port,
    async stop() {
      clearInterval(heartbeat);
      clearInterval(maintenance);
      await sockets.shutdown();
      await server.stop(true);
    },
  };
}
