import { z } from "zod";

const origin = z
  .url({ protocol: /^https?$/ })
  .refine((value) => {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/" &&
      (url.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    );
  }, "Use an HTTPS origin or a loopback development URL")
  .transform((value) => new URL(value).origin);

const config = z
  .object({
    PORT: z.coerce.number().int().min(0).max(65535).default(8080),
    BASE_URL: origin,
    FRONTEND_URL: origin,
    GOOGLE_CLIENT_ID: z.string().trim().min(1),
    GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    COOKIE_DOMAIN: z
      .string()
      .trim()
      .toLowerCase()
      .transform((d) => d.replace(/^\./, "") || undefined)
      .optional(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    TRUST_PROXY_HEADERS: z.stringbool().default(false),
    TRUSTED_PROXY_CIDRS: z.string().default(""),
    SENTRY_DSN: z.string().optional(),
    SENTRY_ENVIRONMENT: z.string().default("development"),
  })
  .refine(
    ({ FRONTEND_URL, BASE_URL, COOKIE_DOMAIN: domain }) => {
      const web = new URL(FRONTEND_URL),
        api = new URL(BASE_URL);
      if (web.protocol !== api.protocol) return false;
      if (!domain) return web.hostname === api.hostname;
      return (
        /^[a-z\d-]+(?:\.[a-z\d-]+)+$/.test(domain) &&
        [web, api].every((url) => url.hostname === domain || url.hostname.endsWith("." + domain))
      );
    },
    {
      path: ["COOKIE_DOMAIN"],
      message: "Web and API must share the same scheme and cookie domain for SSR",
    },
  );

export type Config = z.infer<typeof config>;

export function readConfig(env: Record<string, string | undefined> = Bun.env): Config {
  const result = config.safeParse(env);
  if (result.success) return result.data;
  // Never include values of connection strings or secrets in startup logs.
  throw new Error(
    "Invalid configuration for " + result.error.issues.map((i) => i.path.join(".")).join(", "),
  );
}
