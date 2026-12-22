# Compositions web

Run the [workspace setup](../../README.md#local-development) first. Use `bun run dev --filter=web` from the repository root if the API is already running. The web server needs `VITE_GAME_SERVER_URL` at build time and runtime.

Vite+ runs `vp dev` and `vp build` inside this workspace. The production build uses Nitro's Bun preset. From the repository root, run `bun run build --filter=web` followed by `bun run --cwd apps/web start`.

Bun runs the DOM tests with jsdom. Run `bun test ./apps/web` from the root. The dev-only [game board](http://localhost:3000/en/dev-ui) and [leaderboard](http://localhost:3000/en/dev-ui?view=elo) use local data. Replace `en` with `lv` to test Latvian.

Edit translations in `messages`. The workspace postinstall and Vite+ plugin generate `src/paraglide`. TanStack Router generates `src/routeTree.gen.ts`. Import shared request and response types from `@compositions/protocol` and card helpers from `@compositions/game`.
