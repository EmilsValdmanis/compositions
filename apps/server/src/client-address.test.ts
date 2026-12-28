import { expect, it } from "bun:test";
import { clientAddress } from "./client-address";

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
