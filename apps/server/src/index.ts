import * as Sentry from "@sentry/bun";
import { SQL } from "bun";
import { DrizzleQueryError } from "drizzle-orm";
import { connect } from "@compositions/db";
import { readConfig } from "./config";
import { serve } from "./server";

const config = readConfig();
const sentry = config.SENTRY_ENVIRONMENT === "production" && !!config.SENTRY_DSN;
if (sentry)
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.SENTRY_ENVIRONMENT,
    // app.onError already reports a sanitized error. Hono's automatic
    // capture would additionally send the original query and its parameters.
    integrations: [Sentry.honoIntegration({ shouldHandleError: () => false })],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    tracesSampler: ({ name }) => (name.endsWith("/health") ? 0 : 0.2),
    beforeSend(event) {
      delete event.request;
      delete event.user;
      delete event.breadcrumbs;
      return event;
    },
  });

function report(error: unknown) {
  if (error instanceof SQL.PostgresError)
    error = new Error(`Database error (${error.errno ?? error.code})`);
  // Better Auth wraps query errors (including the session token) in an APIError.
  const safe =
    error instanceof DrizzleQueryError ||
    (error instanceof Error && error.cause instanceof DrizzleQueryError)
      ? new Error("Database query failed")
      : error;
  console.error(safe);
  if (sentry) Sentry.captureException(safe);
}

const db = connect(config.DATABASE_URL);
try {
  const server = await serve(config, db, report);
  console.info("Compositions listening on port", server.port);
  let closing = false;
  async function stop() {
    if (closing) return;
    closing = true;
    await server.stop();
    await db.$client.close();
    if (sentry) await Sentry.close(2000);
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
} catch (error) {
  report(error);
  await db.$client.close();
  if (sentry) await Sentry.close(2000);
  process.exitCode = 1;
}
