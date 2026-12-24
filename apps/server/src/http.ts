import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { methodNotAllowed } from "hono/method-not-allowed";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { requiredOnboardingVersion, signIn, type Auth, type Session } from "@compositions/auth";
import {
  analytics,
  bugReport,
  bugReports,
  completeReport,
  gameHistory,
  isDatabaseUnavailable,
  leaderboard,
  parseCursor,
  playerProfile,
  schema,
  type Database,
} from "@compositions/db";
import {
  adminAnalyticsRangeSchema,
  guestNameSchema,
  DEFAULT_LEADERBOARD_METRIC,
  DEFAULT_LEADERBOARD_SCOPE,
  LEADERBOARD_PAGE_SIZE,
  gameHistoryFilterSchema,
  leaderboardMetricSchema,
  leaderboardScopeSchema,
  type AuthSession,
} from "@compositions/protocol/http";
import type { Config } from "./config";
import type { Limits } from "./limits";

class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 429,
    readonly code: string,
  ) {
    super(code);
  }
}

function positive(value: string | undefined, fallback: number, maximum = Number.MAX_SAFE_INTEGER) {
  const input = value?.trim();
  if (!input) return fallback;
  const n = Number(input);
  if (!/^\d+$/.test(input) || !Number.isSafeInteger(n) || n < 1 || n > maximum)
    throw new HttpError(400, "invalid_pagination");
  return n;
}
function pagination(c: Context, size: number, max: number) {
  const pageSize = positive(c.req.query("pageSize"), size, max);
  return { pageSize, page: positive(c.req.query("page"), 1, Math.floor(10_000 / pageSize) + 1) };
}
function idParam(c: Context) {
  const id = c.req.param("id");
  if (!id || !z.uuid().safeParse(id).success) throw new HttpError(404, "not_found");
  return id;
}
function found<T>(value: T | null) {
  if (value === null) throw new HttpError(404, "not_found");
  return value;
}
function problem(code: string) {
  return { code, message: code.replaceAll("_", " ") };
}
function sessionResponse({ user }: Session): AuthSession {
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.isAnonymous ? "" : user.email,
      isGuest: user.isAnonymous || undefined,
      image: user.image ?? "",
      isAdmin: user.isAdmin,
      onboardingVersion: user.onboardingVersion,
      requiredOnboardingVersion,
    },
  };
}

interface Options {
  auth: Auth;
  config: Config;
  db: Database;
  limits: Limits;
  revoke: (sessionId: string) => void;
  releaseGuest?: (userId: string) => Promise<void>;
  report: (error: unknown) => void;
}
export function createHttp({ db, auth, config, limits, revoke, releaseGuest, report }: Options) {
  const app = new Hono<{ Bindings: { ip: string } }>({ strict: false });
  const session = (c: Context) => auth.api.getSession({ headers: c.req.raw.headers });
  async function requireUser(c: Context) {
    const current = await session(c);
    if (!current) throw new HttpError(401, "auth_required");
    return current.user;
  }
  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json(problem(error.code), error.status);
    report(error);
    if (isDatabaseUnavailable(error)) return c.json(problem("service_unavailable"), 503);
    return c.json(problem("internal_error"), 500);
  });
  app.notFound((c) => c.json(problem("not_found"), 404));
  app.use(
    methodNotAllowed({
      app,
      onMethodNotAllowed: (c, methods) =>
        c.json(problem("method_not_allowed"), 405, { Allow: methods.join(", ") }),
    }),
  );

  app.get("/health", async (c) => {
    c.header("Access-Control-Allow-Origin", "*");
    try {
      await db.ready();
      const query = db.$client`select 1`;
      const timeout = setTimeout(() => query.cancel(), 2000);
      await query.finally(() => clearTimeout(timeout));
      return c.json({ status: "ok" });
    } catch (e) {
      report(e);
      return c.json({ status: "unavailable" }, 503);
    }
  });

  app.use(
    cors({
      origin: config.FRONTEND_URL,
      credentials: true,
      allowMethods: ["GET", "POST", "OPTIONS"],
    }),
  );
  app.use(async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (!limits.allow("http", c.env.ip)) throw new HttpError(429, "rate_limit_exceeded");
    const origin = c.req.header("origin");
    if (c.req.method === "POST" && origin !== undefined && origin !== config.FRONTEND_URL)
      throw new HttpError(403, "invalid_origin");
    await db.ready();
    await next();
  });

  // Expose just the OAuth callback and the endpoints used by the app.
  app.post(
    "/auth/guest",
    bodyLimit({ maxSize: 1024, onError: (c) => c.json(problem("payload_too_large"), 413) }),
    async (c) => {
      if (c.req.header("origin") !== config.FRONTEND_URL)
        throw new HttpError(403, "invalid_origin");
      // A stale sign-in screen in another tab must never replace a signed-in user.
      if (await session(c)) return c.body(null, 204);
      if (!limits.allow("guest", c.env.ip)) throw new HttpError(429, "rate_limit_exceeded");
      const parsed = z
        .object({ name: guestNameSchema })
        .safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) throw new HttpError(400, "invalid_guest_name");
      // Supply only validated fields to Better Auth. Never expose its bearer token.
      const { headers } = await auth.api.signInAnonymous({
        headers: new Headers({
          origin: config.FRONTEND_URL,
          "x-guest-name": encodeURIComponent(parsed.data.name),
        }),
        returnHeaders: true,
      });
      for (const cookie of headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true });
      return c.body(null, 204);
    },
  );
  app.get("/auth/google", (c) => signIn(auth, config.FRONTEND_URL, c.req.query("returnTo")));
  app.on("GET", ["/api/auth/callback/google", "/api/auth/error"], (c) => {
    // Better Auth cannot see the TCP peer. Forward only the address our
    // trusted-proxy policy resolved, replacing client-supplied values.
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-forwarded-for", c.env.ip);
    return auth.handler(new Request(c.req.raw, { headers }));
  });
  app.get("/auth/session", async (c) => {
    const current = await session(c);
    return c.json(current ? sessionResponse(current) : null);
  });
  app.post("/auth/onboarding/complete", async (c) => {
    const { id } = await requireUser(c);
    await db
      .update(schema.user)
      .set({
        onboardingVersion: sql`greatest(${schema.user.onboardingVersion},${requiredOnboardingVersion})`,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, id));
    return c.body(null, 204);
  });
  app.post("/auth/logout", async (c) => {
    const current = await session(c);
    const { headers } = await auth.api.signOut({ headers: c.req.raw.headers, returnHeaders: true });
    if (current) {
      // Better Auth clears cookies even after an adapter error. Verify
      // revocation before acknowledging logout to a connected client.
      const [live] = await db
        .select({ id: schema.session.id })
        .from(schema.session)
        .where(eq(schema.session.id, current.session.id));
      if (live) throw new Error("Session revocation failed");
      revoke(current.session.id);
      if (current.user.isAnonymous) await releaseGuest?.(current.user.id);
    }
    for (const cookie of headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true });
    return c.body(null, 204);
  });

  app.get("/api/players/:id", async (c) => {
    const profile = found(await playerProfile(db, idParam(c)));
    c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return c.json(profile);
  });
  app.get("/api/players/:id/games", async (c) => {
    const id = idParam(c);
    const mode = gameHistoryFilterSchema.safeParse(c.req.query("mode")?.trim() || "all");
    if (!mode.success) throw new HttpError(400, "invalid_game_mode");
    const history = found(await gameHistory(db, id, mode.data, pagination(c, 10, 50)));
    c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    return c.json(history);
  });
  app.get("/api/leaderboard", async (c) => {
    const { id } = await requireUser(c);
    const q = c.req.query();
    const limit = positive(q.limit, LEADERBOARD_PAGE_SIZE, LEADERBOARD_PAGE_SIZE);
    const metric = leaderboardMetricSchema.safeParse(
      q.metric?.trim() || DEFAULT_LEADERBOARD_METRIC,
    );
    const scope = leaderboardScopeSchema.safeParse(q.scope?.trim() || DEFAULT_LEADERBOARD_SCOPE);
    if (!metric.success) throw new HttpError(400, "invalid_metric");
    if (!scope.success) throw new HttpError(400, "invalid_scope");
    const cursor = q.cursor?.trim()
      ? parseCursor(q.cursor.trim(), metric.data, scope.data)
      : undefined;
    if (cursor === null) throw new HttpError(400, "invalid_cursor");
    const result = await leaderboard(db, id, metric.data, scope.data, limit, cursor);
    c.header("Cache-Control", "private, max-age=30, stale-while-revalidate=120");
    return c.json(result);
  });

  app.use("/api/admin/*", async (c, next) => {
    const user = await requireUser(c);
    if (!user.isAdmin) throw new HttpError(403, "admin_required");
    await next();
  });
  app.get("/api/admin/bug-reports", async (c) =>
    c.json(await bugReports(db, pagination(c, 20, 100))),
  );
  app.get("/api/admin/bug-reports/:id", async (c) =>
    c.json(found(await bugReport(db, idParam(c)))),
  );
  app.post("/api/admin/bug-reports/:id/complete", async (c) => {
    if (!(await completeReport(db, idParam(c)))) throw new HttpError(404, "not_found");
    return c.body(null, 204);
  });
  app.get("/api/admin/analytics", async (c) => {
    const range = adminAnalyticsRangeSchema.safeParse(c.req.query());
    if (!range.success) throw new HttpError(400, "invalid_date_range");
    return c.json(await analytics(db, range.data));
  });
  return app;
}
