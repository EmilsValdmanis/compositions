// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "bun:test";
import { getLocale, overwriteGetLocale } from "#/paraglide/runtime.js";

const { useInfiniteQuery } = vi.hoisted(() => ({ useInfiniteQuery: vi.fn() }));
await vi.mock("@tanstack/react-query", () => ({
  useInfiniteQuery,
  infiniteQueryOptions: (options: unknown) => options,
}));
await vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
const { LeaderboardPage } = await import("./leaderboard-page");
const originalGetLocale = getLocale;
afterEach(() => {
  cleanup();
  overwriteGetLocale(originalGetLocale);
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function rankings(count: number, start = 1) {
  return Array.from({ length: count }, (_, index) => {
    const rank = start + index;
    return { playerId: String(rank), name: `Player ${rank}`, rank, score: 2000 - rank };
  });
}

it("virtualizes measured rows, pins the viewer offscreen and keeps the scroll position across pages", () => {
  const first = rankings(50);
  const page = { players: first, placement: first[47] };
  const fetchNextPage = vi.fn();
  const query = { data: { pages: [page] }, hasNextPage: true, fetchNextPage };
  useInfiniteQuery.mockReturnValue(query);
  vi.spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, 0, 300, 64),
  );
  const view = render(<LeaderboardPage playerId="48" />);
  const table = screen.getByRole("table");
  const scroller = table.parentElement!;
  Object.defineProperty(scroller, "clientHeight", { value: 320 });
  fireEvent.scroll(scroller);
  expect(fetchNextPage).not.toHaveBeenCalled();
  expect(screen.getByText("Player 1")).toBeTruthy();
  expect(screen.queryByText("Player 30")).toBeNull();
  expect(screen.getByRole("row", { name: "Your placement" })).toBeTruthy();

  scroller.scrollTop = 2600;
  fireEvent.scroll(scroller);
  expect(screen.queryByText("Player 1")).toBeNull();
  expect(screen.queryByRole("row", { name: "Your placement" })).toBeNull();
  expect(screen.getByText("Player 48").closest("tr")?.getAttribute("aria-current")).toBe("true");
  expect(fetchNextPage).toHaveBeenCalledOnce();
  const offset = scroller.scrollTop;
  const topPadding = () =>
    table
      .querySelector<HTMLElement>("tbody tr[aria-hidden] td")!
      .style.getPropertyValue("--spacer");
  const measuredHeight = topPadding();
  expect(parseFloat(measuredHeight)).toBeGreaterThan(0);

  useInfiniteQuery.mockReturnValue({ ...query, isFetching: true, isFetchingNextPage: true });
  view.rerender(<LeaderboardPage playerId="48" />);
  useInfiniteQuery.mockReturnValue({
    ...query,
    data: { pages: [page, { players: rankings(50, 51) }] },
  });
  view.rerender(<LeaderboardPage playerId="48" />);
  expect(scroller.scrollTop).toBe(offset);
  expect(topPadding()).toBe(measuredHeight);
  expect(screen.getByText("Player 51")).toBeTruthy();
  expect(screen.queryByText("Player 100")).toBeNull();
  expect(fetchNextPage).toHaveBeenCalledOnce();
  scroller.scrollTop = 0;
  fireEvent.scroll(scroller);
  expect(screen.getByText("Player 1")).toBeTruthy();
  expect(screen.getByRole("row", { name: "Your placement" })).toBeTruthy();
});

it("keeps the viewer pinned while their mounted row is outside the visible table", () => {
  const players = rankings(50);
  useInfiniteQuery.mockReturnValue({ data: { pages: [{ players, placement: players[8] }] } });
  let visibility!: (...changes: boolean[]) => void;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
        visibility = (...changes) => notify(changes.map((isIntersecting) => ({ isIntersecting })));
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  const view = render(<LeaderboardPage playerId="9" />);
  const row = screen.getByText("Player 9").closest("tr");
  expect(observe).toHaveBeenCalledWith(row);
  const pin = () => screen.queryByRole("row", { name: "Your placement" });
  act(() => visibility(true, false));
  expect(within(pin()!).getByText("Player 9")).toBeTruthy();
  act(() => visibility(true));
  expect(pin()).toBeNull();
  act(() => visibility(false));
  expect(pin()).toBeTruthy();
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});

it("connects after loading, allows manual retries, and grows the spacer after scrolling back up", () => {
  const first = { players: rankings(50), placement: null };
  const fetchNextPage = vi.fn();
  const query = { data: { pages: [first] }, hasNextPage: true, fetchNextPage };
  useInfiniteQuery.mockReturnValue({ isPending: true });
  const view = render(<LeaderboardPage playerId="viewer" />);
  useInfiniteQuery.mockReturnValue({ ...query, isFetchNextPageError: true });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  const table = screen.getByRole("table");
  const scroller = table.parentElement!;
  scroller.scrollTop = 2600;
  fireEvent.scroll(scroller);
  expect(screen.getByText("Player 50")).toBeTruthy();
  expect(fetchNextPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Try loading again" }));
  expect(fetchNextPage).toHaveBeenCalledOnce();
  useInfiniteQuery.mockReturnValue({ ...query, isFetching: true, isFetchingNextPage: true });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  scroller.scrollTop = 0;
  fireEvent.scroll(scroller);
  const padding = () =>
    parseFloat(
      table
        .querySelector<HTMLElement>("tbody tr:last-child td")!
        .style.getPropertyValue("--spacer"),
    );
  const before = padding();
  useInfiniteQuery.mockReturnValue({
    ...query,
    data: { pages: [first, { players: rankings(50, 51) }] },
  });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  expect(padding()).toBeGreaterThan(before);
  expect(fetchNextPage).toHaveBeenCalledOnce();
});

it("restarts at the top without requesting a second page when a cursor resets at the bottom", () => {
  const first = { players: rankings(50), placement: null };
  const fetchNextPage = vi.fn();
  const query = { hasNextPage: true, fetchNextPage };
  useInfiniteQuery.mockReturnValue({ ...query, data: { pages: [first] } });
  const view = render(<LeaderboardPage playerId="viewer" />);
  const scroller = screen.getByRole("table").parentElement!;
  scroller.scrollTop = 2600;
  fireEvent.scroll(scroller);
  expect(fetchNextPage).toHaveBeenCalledOnce();
  useInfiniteQuery.mockReturnValue({
    ...query,
    data: { pages: [first] },
    isFetchingNextPage: true,
    isFetching: true,
  });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  const fresh = { players: rankings(50, 101), placement: null, reset: true };
  useInfiniteQuery.mockReturnValue({ ...query, data: { pages: [first, fresh] } });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  expect(fetchNextPage).toHaveBeenCalledOnce();
  expect(screen.getByRole("table").parentElement!.scrollTop).toBe(0);
  expect(screen.getByText("Player 101")).toBeTruthy();
  expect(screen.queryByText("Player 150")).toBeNull();
});

function showPlayers(tier = "gold") {
  useInfiniteQuery.mockReturnValue({
    data: {
      pages: [
        {
          players: [{ playerId: "player", name: "Avery", rank: 1, score: 1450, tier }],
          placement: { playerId: "viewer", name: "Casey", rank: 22, score: 980, tier: "bronze" },
        },
      ],
    },
  });
}

it("opens Elo as the first/default tab with rating, tier and pinned placement", () => {
  overwriteGetLocale(() => "en");
  showPlayers();
  render(<LeaderboardPage playerId="viewer" />);
  const tabs = screen.getAllByRole("tab");
  expect(tabs[0]?.textContent).toBe("Elo rating");
  expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
  expect(useInfiniteQuery.mock.lastCall?.[0].queryKey).toEqual([
    "leaderboard",
    "viewer",
    "elo",
    "friends",
  ]);
  expect(screen.getByText("Gold")).toBeTruthy();
  expect(screen.getByText("1,450")).toBeTruthy();
  const placement = screen.getByRole("row", { name: "Your placement" });
  expect(within(placement).getByText("Bronze")).toBeTruthy();
  expect(within(placement).getByText("980")).toBeTruthy();
});

it("switches statistics and scope without showing a tier for a wins score", () => {
  overwriteGetLocale(() => "en");
  showPlayers();
  render(<LeaderboardPage playerId="viewer" />);
  screen.getByRole("table").parentElement!.scrollTop = 500;
  fireEvent.click(screen.getByRole("tab", { name: "Wins" }));
  expect(screen.getByRole("table").parentElement!.scrollTop).toBe(0);
  expect(useInfiniteQuery.mock.lastCall?.[0].queryKey).toEqual([
    "leaderboard",
    "viewer",
    "wins",
    "friends",
  ]);
  expect(screen.queryByText("Gold")).toBeNull();
  screen.getByRole("table").parentElement!.scrollTop = 500;
  fireEvent.click(screen.getByRole("button", { name: "Global" }));
  expect(screen.getByRole("table").parentElement!.scrollTop).toBe(0);
  expect(useInfiniteQuery.mock.lastCall?.[0].queryKey).toEqual([
    "leaderboard",
    "viewer",
    "wins",
    "global",
  ]);
  fireEvent.click(screen.getByRole("tab", { name: "Elo rating" }));
  expect(screen.getByText("Gold")).toBeTruthy();
});

it.each([
  ["bronze", "Bronze", "Bronza"],
  ["silver", "Silver", "Sudrabs"],
  ["gold", "Gold", "Zelts"],
  ["platinum", "Platinum", "Platīns"],
  ["diamond", "Diamond", "Dimants"],
  ["master", "Master", "Meistars"],
  ["grandmaster", "Grandmaster", "Lielmeistars"],
])("translates %s in both supported languages", (tier, en, lv) => {
  for (const locale of ["en", "lv"] as const) {
    overwriteGetLocale(() => locale);
    showPlayers(tier);
    render(<LeaderboardPage playerId="viewer" />);
    expect(screen.getAllByText(locale === "en" ? en : lv).length).toBeGreaterThan(0);
    cleanup();
  }
});

it("keeps Elo selected for an empty leaderboard", () => {
  overwriteGetLocale(() => "en");
  useInfiniteQuery.mockReturnValue({ data: { pages: [{ players: [], placement: null }] } });
  render(<LeaderboardPage playerId="viewer" />);
  expect(screen.getByRole("tab", { name: "Elo rating" }).getAttribute("aria-selected")).toBe(
    "true",
  );
  expect(screen.queryByRole("table")).toBeNull();
});

it("renders a future server tier without breaking the leaderboard", () => {
  overwriteGetLocale(() => "en");
  showPlayers("champion");
  render(<LeaderboardPage playerId="viewer" />);
  expect(screen.getByText("champion")).toBeTruthy();
  expect(screen.getByText("1,450")).toBeTruthy();
});

it("replaces the visible ranking and pinned placement after a stale cursor reset", () => {
  overwriteGetLocale(() => "en");
  const oldPage = {
    players: [{ playerId: "A", name: "Old leader", rank: 1, score: 1016, tier: "bronze" }],
    placement: { playerId: "viewer", name: "Viewer", rank: 3, score: 984, tier: "bronze" },
  };
  useInfiniteQuery.mockReturnValue({ data: { pages: [oldPage] } });
  const view = render(<LeaderboardPage playerId="viewer" />);
  const freshPage = {
    reset: true,
    players: [{ playerId: "C", name: "New leader", rank: 1, score: 1001, tier: "bronze" }],
    placement: { playerId: "viewer", name: "Viewer", rank: 2, score: 1000, tier: "bronze" },
  };
  useInfiniteQuery.mockReturnValue({ data: { pages: [oldPage, freshPage] } });
  view.rerender(<LeaderboardPage playerId="viewer" />);
  expect(screen.queryByText("Old leader")).toBeNull();
  expect(screen.getByText("New leader")).toBeTruthy();
  expect(
    within(screen.getByRole("row", { name: "Your placement" })).getByText("1,000"),
  ).toBeTruthy();
});
