// @vitest-environment jsdom
import "#/test/player-links";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "bun:test";
import type { LeaderboardMetric, LeaderboardScope } from "@compositions/protocol/http";
import { getLocale, overwriteGetLocale } from "#/paraglide/runtime.js";
import { LeaderboardPage } from "./leaderboard-page";
import { leaderboardKey } from "./queries";

const originalGetLocale = getLocale;
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

afterEach(() => {
  cleanup();
  client.clear();
  overwriteGetLocale(originalGetLocale);
});

function cacheLeader(
  viewer: string,
  metric: LeaderboardMetric,
  scope: LeaderboardScope,
  name: string,
  score: number,
) {
  const player = { playerId: name, name, rank: 1, score, tier: "gold" };
  client.setQueryData(leaderboardKey(viewer, metric, scope), {
    pages: [{ players: [player], placement: null, nextCursor: null, scope, metric }],
    pageParams: [null],
  });
}

function rankingsFor(playerId: string) {
  return (
    <QueryClientProvider client={client}>
      <LeaderboardPage playerId={playerId} />
    </QueryClientProvider>
  );
}

it("switches rankings by metric and scope, and only shows tiers for Elo", () => {
  overwriteGetLocale(() => "en");
  cacheLeader("viewer", "elo", "friends", "Avery", 1450);
  cacheLeader("viewer", "wins", "friends", "Blake", 38);
  cacheLeader("viewer", "wins", "global", "Casey", 102);
  cacheLeader("viewer", "elo", "global", "Devon", 1830);
  render(rankingsFor("viewer"));
  expect(screen.getByText("Avery")).toBeTruthy();
  screen.getByRole("table").parentElement!.scrollTop = 500;
  fireEvent.click(screen.getByRole("tab", { name: "Wins" }));
  const friends = screen.getByRole("table", { name: "Leaderboard: Friends, Wins" });
  expect(friends.parentElement!.scrollTop).toBe(0);
  expect(screen.getByText("Blake")).toBeTruthy();
  expect(screen.getByText("38")).toBeTruthy();
  expect(screen.queryByText("Gold")).toBeNull();

  friends.parentElement!.scrollTop = 500;
  fireEvent.click(screen.getByRole("button", { name: "Global" }));
  const global = screen.getByRole("table", { name: "Leaderboard: Global, Wins" });
  expect(global.parentElement!.scrollTop).toBe(0);
  expect(screen.getByText("Casey")).toBeTruthy();
  expect(screen.getByText("102")).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: "Elo rating" }));
  expect(screen.getByText("Devon")).toBeTruthy();
  expect(screen.getByText("Gold")).toBeTruthy();
});

it("keeps friends rankings private to each viewer", () => {
  cacheLeader("first", "elo", "friends", "Avery", 1450);
  cacheLeader("second", "elo", "friends", "Blake", 1010);
  const view = render(rankingsFor("first"));
  expect(screen.getByText("Avery")).toBeTruthy();
  view.rerender(rankingsFor("second"));
  expect(screen.queryByText("Avery")).toBeNull();
  expect(screen.getByText("Blake")).toBeTruthy();
});
