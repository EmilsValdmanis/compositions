import { SQL } from "bun";
import { expect, it, spyOn } from "bun:test";
import { DrizzleQueryError } from "drizzle-orm";
import { connect } from "./client";
import { createReadiness, isDatabaseUnavailable } from "./readiness";

const url = "postgres://localhost/test";
const starting = new SQL.PostgresError("starting", {
  code: "ERR_POSTGRES_SERVER_ERROR",
  errno: "57P03",
});

it("shares one connection attempt across callers while Postgres wakes", async () => {
  await using pool = new SQL(url);
  const probe = new SQL(url);
  const ready = createReadiness(pool, () => probe);
  using sleep = spyOn(Bun, "sleep").mockResolvedValue();
  using open = spyOn(pool, "connect")
    .mockRejectedValueOnce(
      new SQL.PostgresError("offline", { code: "ERR_POSTGRES_CONNECTION_REFUSED" }),
    )
    .mockResolvedValue(pool);
  using check = spyOn(probe, "connect").mockRejectedValueOnce(starting).mockResolvedValue(probe);

  await Promise.all([ready(), ready(), ready()]);
  expect(open).toHaveBeenCalledTimes(2);
  expect(check).toHaveBeenCalledTimes(2);
  expect(sleep.mock.calls).toEqual([[250], [500]]);
});

it("stops retrying, releases the failed attempt and lets a later request recover", async () => {
  await using pool = new SQL(url);
  const probe = new SQL(url);
  const ready = createReadiness(pool, () => probe);
  using sleep = spyOn(Bun, "sleep").mockResolvedValue();
  using open = spyOn(pool, "connect").mockRejectedValue(starting);
  using check = spyOn(probe, "connect").mockRejectedValue(starting);
  await expect(ready()).rejects.toBe(starting);
  expect(open).toHaveBeenCalledTimes(1);
  expect(check).toHaveBeenCalledTimes(5);
  expect(sleep.mock.calls).toEqual([[250], [500], [1000], [2000], [2000]]);

  open.mockResolvedValue(pool);
  await ready();
  expect(open).toHaveBeenCalledTimes(2);
});

it("fails immediately on invalid database credentials and unexpected errors", async () => {
  const db = connect(url);
  using sleep = spyOn(Bun, "sleep").mockResolvedValue();
  using open = spyOn(db.$client, "connect");
  for (const error of [
    new SQL.PostgresError("invalid password", {
      code: "ERR_POSTGRES_SERVER_ERROR",
      errno: "28P01",
    }),
    new Error("unexpected"),
  ]) {
    open.mockRejectedValueOnce(error);
    await expect(db.ready()).rejects.toBe(error);
  }
  expect(open).toHaveBeenCalledTimes(2);
  expect(sleep).not.toHaveBeenCalled();
  await db.$client.close();
});

it("counts time spent opening connections against the retry window", async () => {
  await using pool = new SQL(url);
  const probe = new SQL(url);
  const ready = createReadiness(pool, () => probe);
  const timeout = new SQL.PostgresError("timeout", { code: "ERR_POSTGRES_CONNECTION_TIMEOUT" });
  let elapsed = 0;
  using _clock = spyOn(performance, "now").mockImplementation(() => elapsed);
  using sleep = spyOn(Bun, "sleep").mockImplementation(async (duration) => {
    elapsed += Number(duration);
  });
  async function slowConnection(): Promise<never> {
    elapsed += 5_000;
    throw timeout;
  }
  using open = spyOn(pool, "connect").mockImplementation(slowConnection);
  using check = spyOn(probe, "connect").mockImplementation(slowConnection);
  await expect(ready()).rejects.toBe(timeout);
  expect(open).toHaveBeenCalledTimes(1);
  expect(check).toHaveBeenCalledTimes(1);
  expect(sleep).toHaveBeenCalledTimes(1);
  expect(elapsed).toBe(10_250);
});

it("classifies both direct and Drizzle-wrapped transient database errors", () => {
  const transient = new SQL.PostgresError("offline", {
    code: "ERR_POSTGRES_CONNECTION_REFUSED",
  });
  const permanent = new SQL.PostgresError("invalid password", {
    code: "ERR_POSTGRES_SERVER_ERROR",
    errno: "28P01",
  });
  expect(isDatabaseUnavailable(transient)).toBe(true);
  expect(isDatabaseUnavailable(new DrizzleQueryError("select 1", [], transient))).toBe(true);
  expect(isDatabaseUnavailable(permanent)).toBe(false);
  expect(isDatabaseUnavailable(new DrizzleQueryError("select 1", [], permanent))).toBe(false);
  expect(isDatabaseUnavailable(new Error("other"))).toBe(false);
});
