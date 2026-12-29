# Compositions web

Run the [workspace setup](../../README.md#local-development) first. Use `bun run dev --filter=web` from the repository root if the API is already running. The web server needs `VITE_GAME_SERVER_URL` at build time and runtime.

Vite+ runs `vp dev` and `vp build` inside this workspace. The production build uses Nitro's Bun preset. From the repository root, run `bun run build --filter=web` followed by `bun run --cwd apps/web start`.

Bun runs the DOM tests with jsdom. Run `bun test ./apps/web` from the root. The dev-only [game board](http://localhost:3000/en/dev-ui) and [leaderboard](http://localhost:3000/en/dev-ui?view=elo) use local data. For focused previews open `/dev-ui?view=` with `start`, `lobby`, `deal`, `board`, `draw`, `busy`, `spectate`, `cards`, `results`, `winner`, `rules`, `elo`, `analytics` or `profile`. The `signin` view uses the real local sign-in form and supports a six-character `room` parameter. Use `/lv/dev-ui` for Latvian.

Tap to select cards. Tap anywhere on a table composition when there is one placement, or use the highlighted ends to choose where a joker goes. Selected cards can extend both ends of a run at once. Drag with a mouse or hold briefly before dragging on touch. Press Space to pick up a focused card, move with the arrow keys and press Space to drop or Escape to cancel. Sort is in the top toolbar. Undo and redo draft edits with Ctrl/⌘ + Z and Ctrl/⌘ + Shift + Z. Invalid groups and additions are highlighted only after a failed discard. Tap a staged card to return it to the hand. The player's avatar offers Clear selection and Reset when applicable. Use the account menu for sound, vibration on supported devices, or reduced motion.

The TanStack developer controls stay out of narrow viewports and focused previews. To use React Scan on desktop, set `VITE_REACT_SCAN=true` in the local web environment before starting the development server.

## Board themes

Open Appearance with the palette button on the sign-in screen or in the game. Choose Light, Dark or System to see the matching previews, then pick a board theme. The browser remembers both settings separately. High Tide is the default.

| Theme | Joker |
| --- | --- |
| High Tide | The Pilferer |
| Carnival Quay | Harbor Fool |
| Solstice | Eclipse |
| Bell Reef | Eight Bells |
| Wrecklight | Ghostlight |

The [theme styles](src/styles/themes) override High Tide's colors and artwork on the document root. Keep the [asset URLs](public/themes) root-relative so they resolve from the compiled stylesheet. Supply day and night scenes in both orientations. The [board stylesheet](src/styles/coast.css) selects the 4K AVIFs for large or high-density screens and the smaller WebPs for phones. The picker uses separate `preview-*.webp` thumbnails.

## Checking the board

- At `/en/dev-ui?view=board`, change the theme, switch between Light and Dark and rotate the viewport. Use `view=cards` to check the joker, suits and card backs. Turn on Reduce motion in a signed-in account to check the instant change. On a high-refresh display, measure the transition and card movement at the display's native refresh rate. Frame rates from a 60 Hz preview cannot confirm 120 Hz performance.
- At `/lv/dev-ui?view=results`, start the next round and choose a custom order. On a phone, open Results while preparing the deal. Closing it should preserve the cut and order. The `winner` preview also shows the four-seat rematch lobby.
- For a real game, open the sign-in preview in two independent browser profiles. Join a Quick game through Share, finish it and vote for a rematch. Check that the dealer rotates and each player sees only their own hand. The [multiplayer notes](../../README.md#playing-together) cover guest access and reconnects.

## UI components

Use Tailwind utilities for page layout and the shared shadcn `ui-sdk-luma` components in `#/components/ui` for controls. Prefer an existing size or variant. Add shared variants to the component and reusable theme tokens to `src/styles/tokens.css`. When `cn` combines a custom font size with a text color, use a typed size such as `text-(length:--text-stat) text-brand` so it keeps both.

Keep coordinated board sizing, card art and animation in CSS where the selectors and calculations are easier to follow together. Pass measured positions through CSS custom properties.

Run `bun run check` at the repository root. CI runs the same command, including all six `@shadcn/lint` rules in Bun’s type-aware lint step. Shared component definitions own their styles. Raw colors, inline styles and unknown classes are still checked there.

## Generated files and shared code

Edit translations in `messages`. The workspace postinstall and Vite+ plugin both read `project.inlang/paraglide.config.ts` when generating `src/paraglide`. Keep the language prefixes there so links work the same in tests and production. TanStack Router generates `src/routeTree.gen.ts`. Import shared request and response types from `@compositions/protocol` and card helpers from `@compositions/game`.
