import type { Server, ServerWebSocket, WebSocketHandler } from "bun";
import { and, eq, gt, inArray } from "drizzle-orm";
import type { Auth } from "@compositions/auth";
import { schema, type Database } from "@compositions/db";
import { ClientError, parseCommand, type Command, type GameEvent } from "@compositions/protocol";
import type { Peer } from "./audience";
import { Bucket, type Limits } from "./limits";
import type { Lobby } from "./lobby";

type Login = { id: string; expiresAt: number; verifiedAt: number; peer: Peer };
const gameplayCommands = new Set<Command["type"]>([
  "draw",
  "play",
  "play_and_discard",
  "discard",
  "draft_update",
  "set_hand_order",
  "send_emote",
]);
// Heartbeats revalidate all connected sessions every 25s. If verification is
// overdue, fall back to a fresh database check before accepting gameplay frames.
const maxUnverifiedMs = 45_000;
export type Connection = {
  ip: string;
  cookie: string;
  bucket: Bucket;
  pending: boolean;
  queued: number;
  tail: Promise<void>;
  deadline?: ReturnType<typeof setTimeout>;
  login?: Login;
};
type Socket = ServerWebSocket<Connection>;

function fail(ws: Socket, code: string, action?: string, requestId?: string) {
  const event: GameEvent = { type: "error", data: { code, action, requestId } };
  if (ws.readyState === 1) ws.sendText(JSON.stringify(event));
}

export class Sockets {
  private readonly clients = new Set<Socket>();
  private readonly closing = new Set<Promise<void>>();
  private closed = false;
  constructor(
    private readonly db: Database,
    private readonly auth: Auth,
    private readonly lobby: Lobby,
    private readonly limits: Limits,
    private readonly report: (error: unknown) => void,
  ) {}

  upgrade(server: Server<Connection>, request: Request, ip: string) {
    if (this.closed) return new Response(null, { status: 503 });
    if (!this.limits.begin(ip))
      return Response.json({ code: "rate_limit_exceeded" }, { status: 429 });
    const data: Connection = {
      ip,
      cookie: request.headers.get("cookie") ?? "",
      bucket: new Bucket(20, 60),
      pending: true,
      queued: 0,
      tail: Promise.resolve(),
    };
    if (server.upgrade(request, { data })) return;
    this.limits.release(ip);
    return new Response(null, { status: 400 });
  }

  private release(data: Connection) {
    if (!data.pending) return;
    data.pending = false;
    clearTimeout(data.deadline);
    this.limits.release(data.ip);
    data.cookie = "";
  }

  private async active(login: Login) {
    const { id, expiresAt, peer } = login;
    const startedAt = Date.now();
    if (startedAt >= expiresAt) return false;
    const { session } = schema;
    const [row] = await this.db
      .select({ id: session.id })
      .from(session)
      .where(
        and(eq(session.id, id), eq(session.userId, peer.userId), gt(session.expiresAt, new Date())),
      );
    if (!row || Date.now() >= expiresAt) return false;
    login.verifiedAt = Math.max(login.verifiedAt, startedAt);
    return true;
  }

  private async connect(ws: Socket) {
    const data = ws.data;
    await this.db.ready();
    const current = await this.auth.api.getSession({
      headers: new Headers({ cookie: data.cookie }),
    });
    if (!current) throw new ClientError("auth_required");
    const { user, session } = current;
    const peer: Peer = {
      userId: user.id,
      isGuest: user.isAnonymous || undefined,
      name: user.name.trim() || user.email || user.id,
      imageUrl: user.image ?? "",
      send: (text) => {
        if (ws.readyState === 1) ws.sendText(text);
      },
    };
    data.login = {
      id: session.id,
      expiresAt: session.expiresAt.getTime(),
      verifiedAt: 0,
      peer,
    };
    // Register before rechecking so a logout racing the handshake either
    // closes this socket or invalidates the session below.
    if (!(await this.active(data.login))) throw new ClientError("auth_required");
    if (ws.readyState !== 1) return;
    this.release(data);
    await this.lobby.connect(peer);
  }

  private async receive(ws: Socket, text: string) {
    if (ws.readyState !== 1) return;
    const { login } = ws.data;
    let action: string | undefined, requestId: string | undefined;
    let validating = false;
    try {
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw new ClientError("invalid_data");
      }
      if (raw && typeof raw === "object") {
        if ("type" in raw && typeof raw.type === "string" && raw.type.length <= 64)
          action = raw.type;
        if ("requestId" in raw && typeof raw.requestId === "string" && raw.requestId.length <= 128)
          requestId = raw.requestId;
      }
      const cmd = parseCommand(raw);
      if (!login) {
        if (cmd.type !== "connect") throw new ClientError("connect_first");
        await this.connect(ws);
        return;
      }
      if (cmd.type === "connect") throw new ClientError("already_connected");
      validating = true;
      const now = Date.now();
      const needsDbCheck =
        !gameplayCommands.has(cmd.type) || now - login.verifiedAt > maxUnverifiedMs;
      if (now >= login.expiresAt || (needsDbCheck && !(await this.active(login))))
        throw new ClientError("auth_required");
      validating = false;
      if (ws.readyState === 1) await this.lobby.handle(login.peer, cmd);
    } catch (error) {
      if (!(error instanceof ClientError)) this.report(error);
      const code = error instanceof ClientError ? error.code : "internal_error";
      fail(ws, code, action, requestId);
      if (validating || action === "connect" || code === "auth_required") ws.close(1008, code);
    }
  }

  readonly handlers: WebSocketHandler<Connection> = {
    maxPayloadLength: 64 * 1024,
    idleTimeout: 75,
    sendPings: false,
    backpressureLimit: 1024 * 1024,
    closeOnBackpressureLimit: true,
    open: (ws) => {
      if (this.closed) {
        this.release(ws.data);
        ws.close(1001);
        return;
      }
      this.clients.add(ws);
      ws.data.deadline = setTimeout(() => ws.close(1008, "Connect timeout"), 10_000);
    },
    message: (ws, message) => {
      const data = ws.data;
      if (typeof message !== "string") {
        ws.close(1003, "Expected JSON text");
        return;
      }
      if (!data.bucket.allow() || data.queued >= 60) {
        fail(ws, "rate_limit_exceeded");
        ws.close(1008, "Rate limit exceeded");
        return;
      }
      // Bun may deliver the next frame before the previous async handler completes.
      data.queued++;
      data.tail = data.tail
        .then(() => this.receive(ws, message))
        .catch(this.report)
        .finally(() => {
          data.queued--;
        });
    },
    close: (ws) => this.disconnect(ws),
  };

  private disconnect(ws: Socket) {
    if (!this.clients.delete(ws)) return;
    this.release(ws.data);
    const task = ws.data.tail
      .then(async () => {
        if (ws.data.login) await this.lobby.disconnect(ws.data.login.peer);
      })
      .catch(this.report);
    this.closing.add(task);
    void task.then(() => this.closing.delete(task));
  }

  revoke = (id: string) => {
    for (const ws of this.clients) if (ws.data.login?.id === id) ws.close(1008, "auth_required");
  };

  async heartbeat() {
    const connected = [...this.clients].filter((ws) => ws.data.login);
    if (!connected.length) return;
    const { session } = schema;
    const active = new Set<string>();
    const startedAt = Date.now();
    try {
      const ids = [...new Set(connected.map((ws) => ws.data.login!.id))];
      const rows = await this.db
        .select({ id: session.id })
        .from(session)
        .where(and(inArray(session.id, ids), gt(session.expiresAt, new Date())));
      for (const row of rows) active.add(row.id);
    } catch (error) {
      this.report(error);
      // Fail closed, but let clients retry when verification is available again.
      for (const ws of connected) ws.close(1008, "internal_error");
      return;
    }
    const now = Date.now();
    for (const ws of connected) {
      const login = ws.data.login!;
      if (!active.has(login.id) || login.expiresAt <= now) ws.close(1008, "auth_required");
      else {
        login.verifiedAt = Math.max(login.verifiedAt, startedAt);
        if (ws.readyState === 1) ws.ping();
      }
    }
  }

  async shutdown() {
    this.closed = true;
    for (const ws of this.clients) {
      ws.close(1001, "Server shutting down");
      this.disconnect(ws);
    }
    await Promise.all(this.closing);
    await this.lobby.drain();
  }
}
