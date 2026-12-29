<p align="center">
  <img src="apps/web/public/favicon.svg" alt="Compositions joker logo" width="96" height="96">
</p>

<h1 align="center">Compositions</h1>

A family card game for two to eight players. Build sets and runs, open with 40 points and get rid of your cards. Quick games last one round. Full games count toward Elo.

[Game rules](RULES.md) · [Statistics and ratings](packages/db/STATISTICS.md) · [Web app](apps/web/README.md)

## Local development

Use Bun 1.5.0 and Docker Compose. Run commands from the repository root. Local development, CI and Railway use PostgreSQL 18.7. Compose uses a separate `postgres-18-data` volume so existing PostgreSQL 19 data stays untouched. The initial Drizzle migration creates a new schema.

```sh
bun install --frozen-lockfile
cp apps/web/.env.sample apps/web/.env
bun -e 'const p="apps/server/.env"; if (await Bun.file(p).exists()) throw Error(p+" exists"); await Bun.write(p,(await Bun.file(p+".sample").text()).replace("BETTER_AUTH_SECRET=", "BETTER_AUTH_SECRET="+crypto.randomUUID()+crypto.randomUUID()))'
bun run db:up
bun run db:migrate
bun run dev
```

Open [the web app](http://localhost:3000/en) or [the development game board](http://localhost:3000/en/dev-ui). The API listens on port 8080. Docker exposes Postgres on loopback port 55432. `bun run db:down` stops the container and keeps its volume.

The development board and [leaderboard](http://localhost:3000/dev-ui?view=elo) use local scenarios. To test real multiplayer, open the [guest sign-in screen](http://localhost:3000/dev-ui?view=signin) in two separate browser profiles. The local sample OAuth values are enough for guests. For Google accounts, configure the OAuth credentials in `apps/server/.env` and register `http://localhost:8080/api/auth/callback/google` as the local redirect URI.

## Playing together

- In the lobby, **Share** opens the device share sheet when available. The sharing menu also copies a room code or link and can display a QR code. The browser generates the QR code locally. The link opens the localized home page and carries the room code through sign-in. A phone scanning a link needs access to the same web host, so a localhost link only works on that computer.
- Sort by rank or suit with **S** or the Sort button in the top toolbar. Tap a staged card to return it to your hand. If a discard fails, the board highlights invalid groups and additions. Use **Ctrl/⌘ + Z** to undo and **Ctrl/⌘ + Shift + Z** to redo. Press **Escape** to clear a selection or **R** to return all staged cards to your hand. Clear and Reset are also available from your avatar.
- Between rounds, choose **Ready for next round**. Each ready seat gets a checkmark. You can cancel until all active players are ready and connected. The next dealer then takes over and the usual cut begins.
- A guest can create or join Quick games. The account menu includes a rules guide. If anyone at the table is a guest, the server restricts that table to Quick mode. Guest play has no public profile, friend requests, spectator access or Elo. Returning in the same browser reconnects a valid session. Signing out or losing the last session to expiry releases the seat and forfeits an active game. Routine maintenance removes abandoned guests after a day and preserves game records.
- Choose **Rematch** in the results or lobby to play the same mode with the same players. Anyone can cancel their own vote. When everyone agrees and is online, the next active player clockwise deals. A seat change or a new game clears the offer.
- From the first rematch, the **Wins** column in final results counts each player's victories across the original game and its rematches. Quick and Full games each award one win to the game winner. A new game started by the host or a change of players resets the tally.
- A temporary disconnect reconnects automatically. If a session ends, **Sign in** returns you to the current page through the sign-in flow. If another tab takes over your seat, use **Reload app** to resume here. The game never resends a move on reconnect.

## Workspace

| Path | Responsibility |
| --- | --- |
| [apps/web](apps/web) | React, TanStack Start and Paraglide, built by Vite+ into a Nitro Bun server |
| [apps/server](apps/server) | Bun.serve, Hono routes, WebSocket connections and room ownership |
| [packages/protocol](packages/protocol) | Zod contracts and inferred types for HTTP and WebSocket messages |
| [packages/game](packages/game) | Card rules, scoring, legal moves, snapshots and shared draft helpers |
| [packages/db](packages/db) | Drizzle, Bun SQL, Postgres migrations, analytics, social data and Elo |
| [packages/auth](packages/auth) | Better Auth, Google OAuth, guest access and database sessions |

Turbo 2.11.17 orchestrates `dev` and `build`. Use `--filter=web` or `--filter=server` to select an app. Database migrations are explicit. Run `bun run db:generate` after editing the schema, review the SQL, then run `bun run db:check` and `bun run db:migrate`.

## Verification

```sh
bun run check          # bun check, type-aware bun lint and bun fmt --check
bun run format         # apply bun fmt
bun run test           # Bun unit tests and DOM tests
bun run build          # web and server
bun run bench          # discard-pickup search
bun audit --audit-level high

export TEST_DATABASE_URL='postgres://postgres:postgres@127.0.0.1:55432/compositions?sslmode=disable'
bun run test:integration
bun run test:coverage
```

The coverage command includes the integration suite and enforces 100% line coverage on the loaded application modules, excluding test harnesses and the migration CLI. Database suites each create, migrate and remove a unique database. The test role needs `CREATEDB`. Tests exercise signed sessions and real sockets on ephemeral local ports. They never use a real Google account.

## Railway

Use a [shared monorepo](https://docs.railway.com/deployments/monorepo) with the repository root as the build context for both services and a fresh Postgres service pinned to `ghcr.io/railwayapp-templates/postgres-ssl:18.7`. Install with `bun install --frozen-lockfile`. Use Bun 1.5.0 for build and runtime. CI only validates pull requests.

| Service | Build | Pre-deploy | Start | Health |
| --- | --- | --- | --- | --- |
| API | `bun run build --filter=server` | `bun run db:migrate` | `bun run --cwd apps/server start` | `/health` |
| Web | `bun run build --filter=web` | | `bun run --cwd apps/web start` | `/favicon.svg` |

- Run **one API replica**. Live connections and rooms belong to one process. Room revisions protect against stale writes. Keep the web and API hosts under a shared domain you control so SSR and the WebSocket handshake can read the same session.
- For the API, use [the server environment sample](apps/server/.env.sample). Set `DATABASE_URL` to the Postgres private connection URL. Set `BASE_URL=https://api.example.com`, `FRONTEND_URL=https://play.example.com`, `COOKIE_DOMAIN=example.com` and a private random `BETTER_AUTH_SECRET` of at least 32 characters. Register `https://api.example.com/api/auth/callback/google` in Google OAuth and supply the client ID and secret. Both servers respect `PORT`.
- Set `TRUST_PROXY_HEADERS=true` only when the API receives exclusively trusted [Railway edge requests](https://docs.railway.com/networking/public-networking/specs-and-limits) with a replaced `X-Real-IP` header. Otherwise leave it disabled or specify trusted reverse proxy networks via `TRUSTED_PROXY_CIDRS`.
- For the web build **and** runtime, set `VITE_GAME_SERVER_URL` to the public API origin. The browser uses that URL for OAuth and WebSockets. The web server forwards cookies on private requests only.
- Monitoring is optional. Set `SENTRY_DSN` and `SENTRY_ENVIRONMENT=production` on the API. Use `VITE_SENTRY_DSN` for the public web DSN and `SENTRY_AUTH_TOKEN` only during the web build if uploading source maps.

### Sleep and wake-up

The web app skips the session lookup when neither Better Auth session token cookie is present. If a token is present, the API still validates it for each request.

The production `web` and `server` services use [Railway edge rules](https://docs.railway.com/networking/edge-rules) to return 404 for common scanner paths before a container wakes. The [ruleset](deploy/railway-edge-rules.json) is managed separately from application deployments. To reproduce it, use **Settings → Edge → Edge Rules → Edit as JSON** on each service. Merge with any existing rules before saving. To roll back, disable the scanner rule on both services.

Name the services `web`, `server` (API) and `Postgres`. From a terminal [linked to the intended Railway environment](https://docs.railway.com/cli/link), run `bun run railway:stage-sleep` once. It [stages](https://docs.railway.com/cli/environment) only `deploy.sleepApplication=true` on those three services, including the Postgres template. Review the staged changes in Railway and deploy them when ready. With different service names, enable **Settings → Deploy → Serverless** on each service instead.

[Railway Serverless](https://docs.railway.com/deployments/serverless) takes effect on the next deployment. Each service can sleep after 5–10 minutes without outbound traffic. Avoid external uptime polling. The API releases idle database connections after 30 seconds and defers hourly cleanup until there is traffic. An active game connection keeps the API and Postgres awake. Use a persistent volume for Postgres.

The API and migration command retry transient Postgres connection failures before running any work. The web app retries reads on network errors and HTTP 502, 503 or 504. It never automatically resends writes, OAuth redirects or game moves. A gateway error on the very first page request can still require a reload because it happens before the app runs.

### API build and fallback

The production API uses Bun 1.5 ahead-of-time compilation (AOT) by default. Build on the target OS and architecture. The build produces both the native executable (`apps/server/dist/compositions`) and the instrumented JavaScript bundle (`apps/server/dist/index.js`). Local development still runs TypeScript in watch mode.

Bun's AOT compiler is experimental. To fall back to JavaScript, change the API start command to `bun run --cwd apps/server start:js`. If native compilation itself fails, use `bun run --cwd apps/server build:js` as the build command too. Both paths use the same environment and pre-deploy migration.
