import { SQL } from "bun";
import { DrizzleQueryError } from "drizzle-orm";

const retryDelays = [250, 500, 1000, 2000, 2000];
const transientErrors = new Set([
  "ERR_POSTGRES_CONNECTION_REFUSED",
  "ERR_POSTGRES_CONNECTION_TIMEOUT",
  "ERR_POSTGRES_CONNECTION_FAILED",
  "57P03", // cannot_connect_now, including Postgres startup and recovery
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08006", // connection_failure
]);

export function isDatabaseUnavailable(error: unknown) {
  let current = error;
  while (current instanceof DrizzleQueryError) current = current.cause;
  return current instanceof SQL.PostgresError && transientErrors.has(current.errno ?? current.code);
}

// A failed Bun pool connection can open all 12 sockets. Use a single connection
// to check for recovery, then reopen the real pool once, without replaying SQL.
async function waitForPostgres(probe: SQL, deadline: number, error: unknown) {
  for (const delay of retryDelays) {
    if (!isDatabaseUnavailable(error) || performance.now() + delay >= deadline) break;
    await Bun.sleep(delay);
    try {
      await probe.connect();
      return;
    } catch (failure) {
      error = failure;
    }
  }
  throw error;
}

export function createReadiness(pool: SQL, createProbe: () => SQL) {
  async function open() {
    const deadline = performance.now() + 8000;
    try {
      await pool.connect();
      return;
    } catch (error) {
      await using probe = createProbe();
      await waitForPostgres(probe, deadline, error);
    }
    await pool.connect();
  }

  // Postgres can sleep while the API is still running. Concurrent callers share one wake-up.
  let opening: Promise<void> | undefined;
  return () =>
    (opening ??= open().finally(() => {
      opening = undefined;
    }));
}
