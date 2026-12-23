import { beforeAll, afterAll } from "bun:test";
import { SQL } from "bun";
import { connect, schema } from "@compositions/db";
import { createAuth } from "@compositions/auth";
import { makeSignature } from "better-auth/crypto";
import { readConfig } from "../src/config";
import { migrateDatabase } from "@compositions/db/migrate";

// Only create and remove a random, test-owned database. Never truncate
// tables in the connection URL or fall back to the application database.
export function isolatedDatabase() {
  const url = Bun.env.TEST_DATABASE_URL;
  if (!url)
    throw new Error("Set TEST_DATABASE_URL to a Postgres instance with CREATEDB permission");
  const admin = new SQL(url);
  const target = new URL(url);
  const name = "compositions_test_" + crypto.randomUUID().replaceAll("-", "");
  target.pathname = "/" + name;
  const db = connect(target.href);
  let created = false;
  beforeAll(async () => {
    await admin.unsafe("create database " + name);
    created = true;
    await migrateDatabase(db);
  });
  afterAll(async () => {
    await db.$client.close();
    if (created) await admin.unsafe("drop database " + name);
    await admin.close();
  });
  async function addUser(name: string, isAdmin = false) {
    const [u] = await db
      .insert(schema.user)
      .values({ name, email: crypto.randomUUID() + "@example.test", emailVerified: true, isAdmin })
      .returning();
    return u!;
  }
  const config = readConfig({
    PORT: "0",
    BASE_URL: "http://localhost:8080",
    FRONTEND_URL: "http://localhost:3000",
    GOOGLE_CLIENT_ID: "test-client",
    GOOGLE_CLIENT_SECRET: "test-secret",
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    DATABASE_URL: target.href,
  });
  const auth = createAuth(db, config);
  async function login(name: string, isAdmin = false) {
    const user = await addUser(name, isAdmin);
    const context = await auth.$context;
    const session = await context.internalAdapter.createSession(user.id, false);
    const signed = session.token + "." + (await makeSignature(session.token, context.secret));
    const cookie = context.authCookies.sessionToken.name + "=" + encodeURIComponent(signed);
    return { user, session, cookie };
  }
  return { db, addUser, config, auth, login };
}
