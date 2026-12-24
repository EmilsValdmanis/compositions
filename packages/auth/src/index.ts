import { anonymous } from "better-auth/plugins/anonymous";
import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { schema, type Database } from "@compositions/db";

export interface AuthConfig {
  BASE_URL: string;
  FRONTEND_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  BETTER_AUTH_SECRET: string;
  COOKIE_DOMAIN?: string;
}

export const requiredOnboardingVersion = 1;

export function createAuth(db: Database, config: AuthConfig) {
  const domain = config.COOKIE_DOMAIN;
  return betterAuth({
    appName: "Compositions",
    baseURL: config.BASE_URL,
    secret: config.BETTER_AUTH_SECRET,
    // The server reports sanitized errors. Adapter logs can include raw session tokens.
    logger: { disabled: true },
    trustedOrigins: [config.FRONTEND_URL],
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    plugins: [
      anonymous({
        // A quick game can still refer to the guest after the session ends.
        disableDeleteAnonymousUser: true,
        generateName: (ctx) => decodeURIComponent(ctx.headers!.get("x-guest-name")!),
      }),
    ],
    socialProviders: {
      google: {
        clientId: config.GOOGLE_CLIENT_ID,
        clientSecret: config.GOOGLE_CLIENT_SECRET,
        overrideUserInfoOnSignIn: true,
      },
    },
    account: { encryptOAuthTokens: true, storeStateStrategy: "database" },
    user: {
      validateUserInfo({ user, source }) {
        if (source.method !== "anonymous" && user.emailVerified !== true)
          return { error: "email_not_verified" };
      },
      additionalFields: {
        isAdmin: { type: "boolean", required: true, defaultValue: false, input: false },
        onboardingVersion: { type: "number", required: true, defaultValue: 0, input: false },
      },
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: config.BASE_URL.startsWith("https:"),
      cookiePrefix: "compositions",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      crossSubDomainCookies: domain ? { enabled: true, domain } : undefined,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type Session = Auth["$Infer"]["Session"];

export function returnURL(frontend: string, path?: string) {
  const root = new URL("/", frontend);
  if (!path?.startsWith("/") || path.startsWith("//")) return root.href;
  const url = URL.parse(path, root.href);
  return url?.origin === root.origin ? url.href : root.href;
}

export async function signIn(auth: Auth, frontend: string, path?: string) {
  const { headers, response } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: returnURL(frontend, path), disableRedirect: true },
    returnHeaders: true,
  });
  if (!response.url) throw new Error("Missing Google authorization URL");
  headers.set("Location", response.url);
  headers.set("Cache-Control", "no-store");
  return new Response(null, { status: 302, headers });
}
