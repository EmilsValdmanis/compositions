import { QueryClient } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "bun:test";

await vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    validator: () => ({ handler: (handler: unknown) => handler }),
  }),
}));
await vi.mock("@tanstack/react-start/server", () => ({
  getCookie: vi.fn(() => "true"),
  getRequestUrl: vi.fn(() => new URL("https://example.test/")),
}));
await vi.mock("#/lib/auth", () => ({
  readRequestSession: vi.fn(),
}));
await vi.mock("#/styles.css?url", () => ({ default: "/styles.css" }));
await vi.mock("#/components/routes/root-document", () => ({
  RootDocument: () => null,
}));
await vi.mock("#/components/routes/global-route-status", () => ({
  GlobalErrorComponent: () => null,
  GlobalNotFoundComponent: () => null,
}));

const { readRequestSession } = await import("#/lib/auth");
const { Route, appContextQueryKey } = await import("#/routes/__root");

function makeSession(name: string) {
  return {
    user: {
      id: "player-1",
      name,
      email: "player@example.test",
      image: "",
      isAdmin: false,
    },
  };
}

beforeEach(() => {
  vi.mocked(readRequestSession).mockReset();
});

it("caches root beforeLoad app context within staleTime and refetches after invalidation or expiry", async () => {
  vi.mocked(readRequestSession)
    .mockResolvedValueOnce(makeSession("Initial"))
    .mockResolvedValueOnce(makeSession("Updated"))
    .mockResolvedValueOnce(null);

  const queryClient = new QueryClient();
  const load = () =>
    (
      Route.options.beforeLoad as (opts: { context: { queryClient: QueryClient } }) => Promise<{
        session: ReturnType<typeof makeSession> | null;
        sidebarOpen: boolean;
        siteOrigin: string;
      }>
    )({ context: { queryClient } });

  const first = await load();
  expect(first.session?.user.name).toBe("Initial");
  expect(readRequestSession).toHaveBeenCalledTimes(1);

  // Subsequent navigation within staleTime uses cached context without refetching.
  const second = await load();
  expect(second.session?.user.name).toBe("Initial");
  expect(readRequestSession).toHaveBeenCalledTimes(1);

  // Explicit invalidation forces beforeLoad to refetch.
  await queryClient.invalidateQueries({ queryKey: appContextQueryKey });
  const afterInvalidation = await load();
  expect(afterInvalidation.session?.user.name).toBe("Updated");
  expect(readRequestSession).toHaveBeenCalledTimes(2);

  // Advancing past staleTime forces beforeLoad to refetch again.
  const now = Date.now();
  using clock = vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
  const afterExpiry = await load();
  expect(afterExpiry.session).toBeNull();
  expect(readRequestSession).toHaveBeenCalledTimes(3);
  clock.mockRestore();
});
