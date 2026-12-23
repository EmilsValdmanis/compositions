import { expect, it, spyOn } from "bun:test";
import { Bucket, clientAddress, Limits } from "./limits";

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
it("only trusts client addresses from configured proxies", () => {
  const headers = new Headers({
    "X-Real-IP": "192.0.2.3",
    "X-Forwarded-For": "192.0.2.4, 192.0.2.5, 10.1.1.1",
  });
  const address = clientAddress({
    TRUST_PROXY_HEADERS: false,
    TRUSTED_PROXY_CIDRS: "10.0.0.0/8,fd00::/8",
  });
  expect(address("192.0.2.2", headers)).toBe("192.0.2.2");
  expect(address("10.2.2.2", headers)).toBe("192.0.2.5");
  expect(address("fd01::1", headers)).toBe("192.0.2.5");
  expect(address("10.2.2.2", new Headers({ "X-Real-IP": "192.0.2.3" }))).toBe("192.0.2.3");
  const railway = clientAddress({ TRUST_PROXY_HEADERS: true, TRUSTED_PROXY_CIDRS: "" });
  expect(railway("10.2.2.2", headers)).toBe("192.0.2.3");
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
