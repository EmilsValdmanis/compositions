import { expect, it, spyOn } from "bun:test";
import { Bucket, Limits } from "./limits";

it("refills token buckets over time and scopes room limits per session", () => {
  const bucket = new Bucket(0.5, 2, 0);
  expect([0, 0, 500, 1999, 2000].map((t) => bucket.allow(t))).toEqual([
    true,
    true,
    false,
    false,
    true,
  ]);
  const limits = new Limits();
  for (let i = 0; i < 3; i++) expect(limits.allow("create_room", "a")).toBe(true);
  expect(limits.allow("create_room", "a")).toBe(false);
  expect(limits.allow("create_room", "b")).toBe(true);
  expect(limits.allow("join_room", "a")).toBe(true);
});

it("limits repeated handshakes and expires idle visitors", () => {
  using now = spyOn(performance, "now").mockReturnValue(0);
  const limits = new Limits();
  for (let i = 0; i < 12; i++) expect(limits.begin("test")).toBe(true);
  expect(limits.begin("test")).toBe(false);
  for (let i = 0; i < 12; i++) limits.release("test");
  now.mockReturnValue(601_000);
  expect(limits.begin("test")).toBe(true);
});
