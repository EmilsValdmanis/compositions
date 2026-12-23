import { expect, it } from "bun:test";
import { returnURL } from "@compositions/auth";
import { readConfig } from "./config";

const config = {
  BASE_URL: "http://localhost:8080/",
  FRONTEND_URL: "http://localhost:3000",
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "test",
  BETTER_AUTH_SECRET: crypto.randomUUID(),
  DATABASE_URL: "postgres://localhost/example",
};
it("allows loopback development and requires a shared domain for authenticated SSR", () => {
  expect(readConfig(config).BASE_URL).toBe("http://localhost:8080");
  const remote = {
    ...config,
    BASE_URL: "https://api.example.test",
    FRONTEND_URL: "https://example.test",
  };
  expect(() => readConfig(remote)).toThrow("COOKIE_DOMAIN");
  expect(readConfig({ ...remote, COOKIE_DOMAIN: ".example.test" }).COOKIE_DOMAIN).toBe(
    "example.test",
  );
  expect(() => readConfig({ ...remote, COOKIE_DOMAIN: "other.test" })).toThrow();
  expect(() => readConfig({ ...remote, BASE_URL: "http://example.test" })).toThrow("BASE_URL");
  expect(() => readConfig({ ...config, BETTER_AUTH_SECRET: "short" })).toThrow(
    "BETTER_AUTH_SECRET",
  );
});
it("restricts OAuth returns to the web origin", () => {
  const base = "https://example.test";
  for (const path of [
    "https://attacker.test",
    "//attacker.test",
    "/\\attacker.test",
    "wrong",
    undefined,
  ]) {
    expect(returnURL(base, path)).toBe(base + "/");
  }
  expect(returnURL(base, "/en/?room=ABC#test")).toBe(base + "/en/?room=ABC#test");
});
