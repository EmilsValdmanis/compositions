import { expect, it, spyOn } from "bun:test";
import { SQL } from "bun";
import {
  adminAnalyticsSchema,
  adminBugReportDetailSchema,
  playerGameHistorySchema,
  authSessionSchema,
  leaderboardPageSchema,
  playerProfileSchema,
} from "@compositions/protocol/http";
import { connect, schema } from "@compositions/db";
import { startGame, reportSnapshot } from "@compositions/game";
import { createHttp } from "../src/http";
import { Limits } from "../src/limits";
import { isolatedDatabase } from "./fixture";

const { db, config, auth, login } = isolatedDatabase();
const revoked = new Set<string>();
const app = createHttp({
  db,
  config,
  auth,
  limits: new Limits(),
  report: console.error,
  revoke: (id) => revoked.add(id),
});
function request(path: string, cookie = "", method = "GET", origin = config.FRONTEND_URL) {
  return app.request(
    config.BASE_URL + path,
    { method, headers: { cookie, origin } },
    { ip: "127.0.0.1" },
  );
}

it("returns health, anonymous session and public player views without leaking identity fields", async () => {
  expect(await (await request("/health")).json()).toEqual({ status: "ok" });
  expect(await (await request("/auth/session")).json()).toBeNull();
  const { user } = await login("Ana");
  const path = "/api/players/" + user.id;
  const response = await request(path);
  const data = await response.json();
  expect(playerProfileSchema.parse(data).name).toBe("Ana");
  expect(data).not.toHaveProperty("email");
  expect(response.headers.get("cache-control")).toContain("public");
  expect(
    playerGameHistorySchema.parse(await (await request(path + "/games")).json()).totalItems,
  ).toBe(0);
  expect((await request(path + "/games?page=2000&pageSize=50")).status).toBe(400);
  expect((await request(path + "/games?mode=bad")).status).toBe(400);
  expect((await request("/api/players/x")).status).toBe(404);
  expect((await request("/auth/logout")).status).toBe(405);
});

it("starts a Google authorization flow with state and PKCE without following the redirect", async () => {
  const response = await request("/auth/google?returnTo=%2Fen");
  expect(response.status).toBe(302);
  const target = new URL(response.headers.get("location")!);
  expect(target.hostname).toBe("accounts.google.com");
  expect(target.searchParams.get("redirect_uri")).toBe(
    config.BASE_URL + "/api/auth/callback/google",
  );
  expect(target.searchParams.get("state")).toBeTruthy();
  expect(target.searchParams.get("code_challenge")).toBeTruthy();
  expect(response.headers.getSetCookie().length).toBeGreaterThan(0);
  expect((await request("/api/auth/sign-up/email", "", "POST")).status).toBe(404);
});

it("requires a verified Google email and preserves onboarding on subsequent sign-ins", async () => {
  // Only the two external provider calls are test doubles. Exercise the real
  // callback, state cookie, account transaction and signed session end to end.
  const provider = (await auth.$context).socialProviders.find((p) => p.id === "google")!;
  const email = crypto.randomUUID() + "@example.test";
  using exchange = spyOn(provider, "validateAuthorizationCode").mockResolvedValue({
    accessToken: "test-provider-token",
  });
  let emailVerified = false;
  using profile = spyOn(provider, "getUserInfo").mockImplementation(async () => ({
    user: { name: "Anna", email, emailVerified },
    data: { sub: "local-google-account" },
  }));
  const cookies = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(";", 1)[0])
      .join("; ");
  async function callbackWithGoogle() {
    const start = await request("/auth/google?returnTo=%2Flv");
    const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
    const callback = await request(
      "/api/auth/callback/google?" + new URLSearchParams({ code: "local-code", state }),
      cookies(start),
    );
    expect(callback.status).toBe(302);
    return callback;
  }
  async function loginWithGoogle() {
    const callback = await callbackWithGoogle();
    expect(callback.headers.get("location")).toBe(config.FRONTEND_URL + "/lv");
    const cookie = cookies(callback);
    const session = authSessionSchema.parse(await (await request("/auth/session", cookie)).json());
    expect(session?.user).toMatchObject({ name: "Anna", email, isAdmin: false });
    return { cookie, user: session!.user };
  }
  const denied = await callbackWithGoogle();
  expect(denied.headers.get("location")).toContain("email_not_verified");
  expect(cookies(denied)).not.toContain("session_token=");
  emailVerified = true;
  const first = await loginWithGoogle();
  expect(first.user.onboardingVersion).toBe(0);
  expect((await request("/auth/onboarding/complete", first.cookie, "POST")).status).toBe(204);
  const second = await loginWithGoogle();
  expect(second.user).toMatchObject({ id: first.user.id, onboardingVersion: 1 });
  emailVerified = false;
  expect((await callbackWithGoogle()).headers.get("location")).toContain("email_not_verified");
  expect(exchange).toHaveBeenCalledTimes(4);
  expect(profile).toHaveBeenCalledTimes(4);
});

it("requires a signed cookie, enforces origins, persists onboarding and revokes sessions on logout", async () => {
  const { user, session, cookie } = await login("Ana");
  const read = async () =>
    authSessionSchema.parse(await (await request("/auth/session", cookie)).json());
  expect((await read())?.user).toMatchObject({
    id: user.id,
    onboardingVersion: 0,
    requiredOnboardingVersion: 1,
    isAdmin: false,
  });
  expect(await (await request("/auth/session", cookie + "x")).json()).toBeNull();
  const post = (path: string, origin?: string) => request(path, cookie, "POST", origin);
  const denied = await post("/auth/logout", "https://unrelated.test");
  expect(denied.status).toBe(403);
  expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  expect((await post("/auth/onboarding/complete")).status).toBe(204);
  expect((await read())?.user.onboardingVersion).toBe(1);
  const logout = await post("/auth/logout");
  expect(logout.status).toBe(204);
  expect(logout.headers.getSetCookie().join(" ")).toContain("Max-Age=0");
  expect(revoked.has(session.id)).toBe(true);
  expect(await read()).toBeNull();
});

it("checks leaderboard pagination and admin access independently", async () => {
  const { cookie } = await login("Ana");
  const admin = await login("Admin", true);
  const url = "/api/admin/bug-reports";
  expect((await request(url)).status).toBe(401);
  expect((await request(url, cookie)).status).toBe(403);
  expect((await request(url, admin.cookie)).status).toBe(200);
  expect(
    (await request("/api/admin/analytics?from=2024-01-01&to=2025-01-01", admin.cookie)).status,
  ).toBe(400);
  expect((await request("/api/leaderboard")).status).toBe(401);
  for (const query of ["limit=51", "metric=other", "scope=other", "cursor=foo"]) {
    expect((await request("/api/leaderboard?" + query, cookie)).status).toBe(400);
  }
  const response = await request("/api/leaderboard", cookie);
  expect(response.headers.get("cache-control")).toContain("private");
  expect(leaderboardPageSchema.parse(await response.json())).toMatchObject({
    scope: "friends",
    metric: "elo",
    players: [],
    placement: null,
  });
});

it("serves complete private reports, retires them once and groups activity by day", async () => {
  const admin = await login("Admin", true);
  const game = startGame(["a", "b"], "full", 0, { dealType: "round_robin", cutSize: 0 });
  const [report] = await db
    .insert(schema.reports)
    .values({
      roomCode: "ABC123",
      reporterPlayerId: crypto.randomUUID(),
      reporterUserId: admin.user.id,
      description: "Broken deal",
      requestedAbort: false,
      round: 1,
      turn: 1,
      gameState: reportSnapshot(game),
      createdAt: new Date("2026-03-01T10:00:00Z"),
    })
    .returning();
  const path = "/api/admin/bug-reports/" + report!.id;
  expect((await request(path)).status).toBe(401);
  const res = await request(path, admin.cookie);
  expect(adminBugReportDetailSchema.parse(await res.json()).description).toBe("Broken deal");
  const analytics = await request(
    "/api/admin/analytics?from=2026-03-01&to=2026-03-02",
    admin.cookie,
  );
  expect(adminAnalyticsSchema.parse(await analytics.json()).current.bugReports).toBe(1);
  const complete = () => request(path + "/complete", admin.cookie, "POST");
  expect((await complete()).status).toBe(204);
  expect((await complete()).status).toBe(404);
  expect((await request(path, admin.cookie)).status).toBe(404);
});

it("retries a refused connection when a health check wakes Postgres", async () => {
  using open = spyOn(db.$client, "connect").mockRejectedValueOnce(
    new SQL.PostgresError("offline", { code: "ERR_POSTGRES_CONNECTION_REFUSED" }),
  );
  const response = await request("/health");
  expect(open).toHaveBeenCalledTimes(2);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

it("reports an unavailable Postgres connection without exposing the cause", async () => {
  const closed = connect(config.DATABASE_URL);
  await closed.$client.close();
  const errors: unknown[] = [];
  const offline = createHttp({
    db: closed,
    config,
    auth,
    limits: new Limits(),
    report: (e) => errors.push(e),
    revoke: () => {},
  });
  const check = (path: string) => offline.request(config.BASE_URL + path, {}, { ip: "127.0.0.1" });
  const health = await check("/health");
  expect(health.status).toBe(503);
  expect(await health.json()).toEqual({ status: "unavailable" });
  expect(errors).toHaveLength(1);
  const profile = await check("/api/players/" + crypto.randomUUID());
  expect(profile.status).toBe(500);
  expect(await profile.json()).toEqual({ code: "internal_error", message: "internal error" });
  using ready = spyOn(closed, "ready").mockRejectedValueOnce(
    new SQL.PostgresError("private diagnostic", { code: "ERR_POSTGRES_CONNECTION_TIMEOUT" }),
  );
  const unavailable = await check("/auth/session");
  expect(ready).toHaveBeenCalledTimes(1);
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toEqual({
    code: "service_unavailable",
    message: "service unavailable",
  });
  expect(errors).toHaveLength(3);
});

it("passes the verified peer address to Better Auth on both public entry points", async () => {
  using handler = spyOn(auth, "handler").mockImplementation(
    async (request) => new Response(request.headers.get("x-forwarded-for")),
  );
  for (const path of ["/api/auth/callback/google", "/api/auth/error"]) {
    const res = await app.request(
      config.BASE_URL + path,
      { headers: { "x-forwarded-for": "192.0.2.1" } },
      { ip: "192.0.2.2" },
    );
    expect(await res.text()).toBe("192.0.2.2");
  }
  expect(handler).toHaveBeenCalledTimes(2);
});

it("rejects malformed, oversized and cross-origin guest requests before issuing a cookie", async () => {
  const post = (body: string, origin?: string, knownLength = true) =>
    app.request(
      config.BASE_URL + "/auth/guest",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(knownLength ? { "Content-Length": String(body.length) } : {}),
          ...(origin ? { origin } : {}),
        },
        body,
      },
      { ip: "127.0.0.21" },
    );
  const valid = JSON.stringify({ name: "Lina" });
  const oversized = JSON.stringify({ name: "Lina", padding: "x".repeat(1024) });
  for (const [body, origin, expected, knownLength] of [
    [valid, undefined, 403],
    [valid, "https://other.example", 403],
    ["{", config.FRONTEND_URL, 400],
    [oversized, config.FRONTEND_URL, 413, true],
    [oversized, config.FRONTEND_URL, 413, false],
  ] as const) {
    const response = await post(body, origin, knownLength);
    expect(response.status).toBe(expected);
    if (expected === 413)
      expect(await response.json()).toMatchObject({ code: "payload_too_large" });
    expect(response.headers.has("set-cookie")).toBe(false);
  }
});

it("issues a signed guest session, validates names and never overwrites an existing login", async () => {
  const guest = (name: string, cookie = "", origin = config.FRONTEND_URL) =>
    app.request(
      config.BASE_URL + "/auth/guest",
      {
        method: "POST",
        headers: { origin, cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ name, isAdmin: true }),
      },
      { ip: "127.0.0.22" },
    );
  expect((await guest("A", "", "")).status).toBe(403);
  for (const name of ["   ", "a".repeat(21), "a\nadmin", "<fake>", "a\u202eb"])
    expect((await guest(name)).status).toBe(400);
  const response = await guest("  Āris Ozols ");
  expect(response.status).toBe(204);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("");
  const setCookie = response.headers.getSetCookie().find((s) => s.includes("session_token="))!;
  expect(setCookie.toLowerCase()).toContain("httponly");
  const cookie = setCookie.split(";")[0]!;
  const identity = authSessionSchema.parse(
    await (await request("/auth/session", cookie)).json(),
  )!.user;
  expect(identity).toMatchObject({ isGuest: true, name: "Āris Ozols", email: "", isAdmin: false });
  expect((await request("/api/players/" + identity.id)).status).toBe(404);
  expect((await request("/api/players/" + identity.id + "/games")).status).toBe(404);
  expect((await guest("Another", cookie)).headers.getSetCookie()).toHaveLength(0);
  const google = await login("Host");
  expect((await guest("Another", google.cookie)).headers.getSetCookie()).toHaveLength(0);
  expect((await request("/auth/onboarding/complete", cookie, "POST")).status).toBe(204);
  expect((await request("/auth/logout", cookie, "POST")).status).toBe(204);
  expect(await (await request("/auth/session", cookie)).json()).toBeNull();
  for (let i = 0; i < 2; i++) expect((await guest("")).status).toBe(400);
  expect((await guest("Nora")).status).toBe(429);
});
