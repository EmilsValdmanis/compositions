import { afterEach, beforeEach, expect, it, spyOn, vi } from "bun:test";
import { authClient } from "./auth-client";
import { startupFetch } from "./startup-fetch";

const url = "https://api.example.test/auth/session";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("backs off on network and gateway errors and preserves session headers", async () => {
  const cold = new Response("starting", { status: 502 });
  const online = Response.json({ user: "test" });
  using send = spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new TypeError("Connection refused"))
    .mockResolvedValueOnce(cold)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 504 }))
    .mockResolvedValue(online);
  const headers = new Headers({ cookie: "session=test" });
  const response = startupFetch(url, { headers });
  await vi.advanceTimersByTimeAsync(249);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(3500);
  expect(await response).toBe(online);
  expect(send).toHaveBeenCalledTimes(5);
  expect(cold.bodyUsed).toBe(true);
  for (const [input, init] of send.mock.calls) {
    expect(input).toBe(url);
    expect(init?.headers).toBe(headers);
  }
});

it("returns the last gateway response intact when the retry budget runs out", async () => {
  using send = spyOn(globalThis, "fetch");
  for (let i = 0; i < 7; i++)
    send.mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
  const response = startupFetch(url);
  await vi.advanceTimersByTimeAsync(8000);
  expect(await (await response).text()).toBe("unavailable");
  expect(send).toHaveBeenCalledTimes(7);
});

it("does not retry application responses or writes, including Request objects", async () => {
  using send = spyOn(globalThis, "fetch");
  for (const status of [401, 403, 404, 429, 500]) {
    send.mockResolvedValueOnce(new Response(null, { status }));
    expect((await startupFetch(url)).status).toBe(status);
  }
  send.mockResolvedValueOnce(new Response(null, { status: 502 }));
  expect((await startupFetch(new Request(url, { method: "POST" }))).status).toBe(502);
  const lost = new TypeError("Connection lost");
  send.mockRejectedValueOnce(lost);
  await expect(startupFetch(url, { method: "POST" })).rejects.toBe(lost);
  expect(send).toHaveBeenCalledTimes(7);
});

it("cancels the backoff immediately when the caller leaves", async () => {
  using send = spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  const controller = new AbortController();
  const response = startupFetch(new Request(url, { signal: controller.signal }));
  await vi.advanceTimersByTimeAsync(10);
  controller.abort();
  await expect(response).rejects.toBe(controller.signal.reason);
  await vi.advanceTimersByTimeAsync(8000);
  expect(send).toHaveBeenCalledTimes(1);
});

it.each([0, 600_000])(
  "wakes the API before a single Google redirect at tab age %i ms",
  async (age) => {
    vi.stubEnv("VITE_GAME_SERVER_URL", "https://api.example.test");
    const assign = vi.fn<(target: URL) => void>();
    vi.stubGlobal("window", { location: { assign } });
    using send = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ status: "ok" }));
    vi.advanceTimersByTime(age);
    const login = authClient.signInWithGoogle("/en?room=ABC");
    expect(assign).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    await login;
    expect(send).toHaveBeenCalledTimes(2);
    for (const [input] of send.mock.calls)
      expect(input instanceof URL && input.href).toBe("https://api.example.test/health");
    expect(assign).toHaveBeenCalledTimes(1);
    const target = assign.mock.calls[0]![0];
    expect(target.pathname).toBe("/auth/google");
    expect(target.searchParams.get("returnTo")).toBe("/en?room=ABC");
  },
);

it("skips the probe on a fresh signed-in page and never resends a sign-out POST", async () => {
  vi.stubEnv("VITE_GAME_SERVER_URL", "https://api.example.test");
  using send = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(null, { status: 502 }),
  );
  await expect(authClient.signOut()).rejects.toThrow("failed to sign out: 502");
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![1]?.method).toBe("POST");
});

it("retries a cold API before posting a guest name once and returning to a local invite", async () => {
  vi.stubEnv("VITE_GAME_SERVER_URL", "https://api.example.test");
  const origin = "https://play.example.test";
  const assign = vi.fn<(url: URL) => void>();
  vi.stubGlobal("window", { location: { assign, origin } });
  using send = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(null, { status: 502 }),
  );
  for (const status of [204, 204, 429, 503]) {
    send.mockResolvedValueOnce(Response.json({ status: "ok" }));
    send.mockResolvedValueOnce(new Response(null, { status }));
  }
  const login = authClient.signInAsGuest("Jānis", "/lv?room=ABCDEF");
  await vi.advanceTimersByTimeAsync(250);
  expect(await login).toBe("success");
  expect(send).toHaveBeenCalledTimes(3);
  for (const [input, init] of send.mock.calls.slice(0, 2)) {
    expect(input instanceof URL && input.href).toBe("https://api.example.test/health");
    expect(init?.method ?? "GET").toBe("GET");
  }
  const endpoint = send.mock.calls[2]![0];
  expect(endpoint instanceof URL && endpoint.href).toBe("https://api.example.test/auth/guest");
  expect(send.mock.calls[2]![1]).toMatchObject({
    method: "POST",
    credentials: "include",
    body: JSON.stringify({ name: "Jānis" }),
  });
  expect(assign.mock.calls[0]![0].href).toBe(origin + "/lv?room=ABCDEF");
  await authClient.signInAsGuest("Lina", "//not-local.example/steal");
  expect(assign.mock.calls[1]![0].href).toBe(origin + "/");
  expect(await authClient.signInAsGuest("Lina", "/")).toBe("limited");
  await expect(authClient.signInAsGuest("Lina", "/")).rejects.toThrow();
  expect(assign).toHaveBeenCalledTimes(2);
  expect(send.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(4);
});
