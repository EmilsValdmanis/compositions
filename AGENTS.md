<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `apps/web/node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Review Checklist

- [ ] Run `bun install --frozen-lockfile` from the repository root before getting started.
- [ ] Run `bun run check`, `bun run test`, and `bun run build` from the root. Use native Bun commands for checking, linting, formatting and testing. Turbo builds both apps.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.

<!--VITE PLUS END-->

## Workspace orchestration

Keep Turbo pinned. Use Bun 1.5.0 from the repository root. Turbo runs `dev` and `build`, with `--filter=web` or `--filter=server` to select one app. Direct `vp` commands run inside `apps/web/`.

Game logic lives in `packages/game` and HTTP and WebSocket contracts in `packages/protocol`. Keep both shareable with the browser. Review `RULES.md` before changing game behavior.

## Frontend styling

- Use Tailwind utilities in JSX for layout, spacing, typography, colors, responsive behavior and interaction states. Do not add raw CSS selectors, `@apply` wrappers or inline styles for routine UI styling.
- Reuse shadcn components and their sizes and variants from `apps/web/src/components/ui`. Add shared variants to the component and reusable theme tokens to `apps/web/src/styles/tokens.css`.
- Reserve custom CSS for cases where Tailwind would obscure the logic, such as coordinated board sizing, card artwork or keyframe animations. Keep those rules scoped to the feature and pass measured positions through CSS custom properties.

## Running the application

Browser verification requires both the server and web app.

1. Configure `apps/server/.env` and `apps/web/.env` as described in README.md.
2. Start Postgres with `bun run db:up` and apply migrations with `bun run db:migrate`.
3. Run `bun run dev` from the root to start both applications.

Database lifecycle and migrations remain explicit. For changes to the server or shared packages, run `bun run test:integration` with a local `TEST_DATABASE_URL` and a role with permission to create temporary databases.

### Before browser testing

- Reuse services that are already running.
- Confirm that both the backend and frontend have started successfully.
- Use the development-only `dev-ui` route instead of Google login.
- If `dev-ui` is missing, add it for testing.
- Check browser console errors and failed network requests.
