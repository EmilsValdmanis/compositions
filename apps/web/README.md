# Compositions web

Run the [workspace setup](../../README.md#local-development) first. Use `bun run dev --filter=web` from the repository root if the API is already running. The web server needs `VITE_GAME_SERVER_URL` at build time and runtime.

Vite+ runs `vp dev` and `vp build` inside this workspace. The production build uses Nitro's Bun preset. From the repository root, run `bun run build --filter=web` followed by `bun run --cwd apps/web start`.

Bun runs the DOM tests with jsdom. Run `bun test ./apps/web` from the root. The dev-only [game board](http://localhost:3000/en/dev-ui) and [leaderboard](http://localhost:3000/en/dev-ui?view=elo) use local data. For focused previews open `/dev-ui?view=` with `start`, `lobby`, `deal`, `board`, `draw`, `busy`, `spectate`, `cards`, `results`, `winner`, `rules`, `elo`, `analytics` or `profile`. The `signin` view uses the real local sign-in form and supports a six-character `room` parameter. Use `/lv/dev-ui` for Latvian.

On the table, tap to select cards and tap a highlighted target to place them. Drag with a mouse or hold briefly before dragging on touch. Press Space to pick up a focused card, move with the arrow keys and press Space to drop or Escape to cancel. The player's own avatar opens hand actions. Use the account menu for sound, vibration on supported devices, or reduced motion.

The TanStack developer controls stay out of narrow viewports and focused previews. To use React Scan on desktop, set `VITE_REACT_SCAN=true` in the local web environment before starting the development server.

## Previewing decks

The [default board](http://localhost:3000/en/dev-ui?view=board) uses High Tide with The Pilferer. The development route accepts an optional `theme` parameter for the four alternative decks. Use the palette button to switch lighting, and rotate the viewport to check the portrait artwork. Change `view=board` to `view=cards` to see every rank, the jokers and an uncovered back.

| Theme | Joker | Board |
| --- | --- | --- |
| Carnival Quay | Harbor Fool | [regatta](http://localhost:3000/en/dev-ui?view=board&theme=regatta) |
| Solstice | Eclipse | [solstice](http://localhost:3000/en/dev-ui?view=board&theme=solstice) |
| Bell Reef | Eight Bells | [coral](http://localhost:3000/en/dev-ui?view=board&theme=coral) |
| Wrecklight | Ghostlight | [ghostlight](http://localhost:3000/en/dev-ui?view=board&theme=ghostlight) |

Each folder in [public/themes](public/themes) contains a stylesheet with light and dark colors, four board paintings and the deck artwork. Keep image URLs in the CSS variables root-relative because the browser resolves them in the stylesheet that uses the variable. The theme query only affects the development preview.

## Checking High Tide

- At `/en/dev-ui?view=board`, switch between Light and Dark. Turn on Reduce motion in a signed-in account to check the instant change. On a high-refresh display, measure the transition and card movement at the display's native refresh rate. Frame rates from a 60 Hz preview cannot confirm 120 Hz performance.
- At `/lv/dev-ui?view=results`, start the next round and choose a custom order. On a phone, open Results while preparing the deal. Closing it should preserve the cut and order. The `winner` preview also shows the four-seat rematch lobby.
- For a real game, open the sign-in preview in two independent browser profiles. Join a Quick game through Share, finish it and vote for a rematch. Check that the dealer rotates and each player sees only their own hand. The [multiplayer notes](../../README.md#playing-together) cover guest access and reconnects.

## UI components

Use Tailwind utilities for page layout and the shared shadcn `ui-sdk-luma` components in `#/components/ui` for controls. Prefer an existing size or variant. Add shared variants to the component and reusable theme tokens to `src/styles/tokens.css`. When `cn` combines a custom font size with a text color, use a typed size such as `text-(length:--text-stat) text-brand` so it keeps both.

Keep coordinated board sizing, card art and animation in CSS where the selectors and calculations are easier to follow together. Pass measured positions through CSS custom properties.

Run `bun run check` at the repository root. CI runs the same command, including all six `@shadcn/lint` rules in Bun’s type-aware lint step. Shared component definitions own their styles. Raw colors, inline styles and unknown classes are still checked there.

## Generated files and shared code

Edit translations in `messages`. The workspace postinstall and Vite+ plugin both read `project.inlang/paraglide.config.ts` when generating `src/paraglide`. Keep the language prefixes there so links work the same in tests and production. TanStack Router generates `src/routeTree.gen.ts`. Import shared request and response types from `@compositions/protocol` and card helpers from `@compositions/game`.
