# Refactor decisions

## Visual direction

High Tide uses a dithered coast, pearl card faces and ink outlines. The interactive prototype's depth comes from perspective on the piles and card turns. Keep ranks and touch targets on the plane of the screen. The day and night layers share the same horizon so the theme can change in place without moving the board. The development board at `/en/dev-ui` exercises the design with the real controls and local game state.

## Game board

- Keep [draft edits, previews and submissions](apps/web/src/game/board/drafts) independent of [pointer and keyboard input](apps/web/src/game/board/drag). Both input methods use the same draft operations. Keep animation timing and DOM measurements in [motion](apps/web/src/game/board/motion).
- Use one table-draft planner for validation, editing, the request, and spectator previews. The four paths separately grouped insertions, reversed entries at the start of a composition, and excluded joker replacements. Keep the start insertion order and separate reclaim operation required by the game.
- Give cards one value comparison, occurrence key, and face-down representation. Board state, composition rendering, dealing, and card animation used or defined those independently. Keep existing hand keys so saved order still applies.
- Let the board report when it finishes or skips the collection animation. The results route previously duplicated the board’s timings and could reveal results before the terminal game snapshot arrived. Schedule score reveals through one phase scheduler.
- Give the discard target one identity. The drag controller and drop zone used matching literals. Use the clipboard helper for copied room codes so the home page uses the same fallback as the other copy actions.
- Remove view props with no reader and tests that assert incidental object identity or historical animation constants. Keep the tests for visible order, validation, and animation behavior.

## Frontend server requests

- Share backend URL resolution and cookie forwarding at the frontend request boundary. Auth, admin, and leaderboard proxy calls each implemented the same forwarding policy. Keep public profile requests anonymous and keep private response cache policy where required.
- Read the request session directly and return the verification result at the game connection endpoint. The client only needed to know whether a session exists. Remove the unused session functions, the former auth library's call shape, and the Google-only sign-in method's provider switch.
- Define the sidebar state cookie next to its serialization policy. The router, shell, and sidebar each knew a piece of the cookie contract.
- Share the theme and motion bootstrap settings with the runtime. Keep the document’s motion attribute in sync when another tab changes or clears storage. Keep toasts centered at the top at every viewport width, independently of the sidebar breakpoint.
- Calculate notification expiry from each incoming snapshot and schedule from the earliest live invite. An invite that arrived after expiring could otherwise remain visible indefinitely.
- Keep the development route guard and route identity together. The shared protected route and the development route both had to know the development URL exception.

## Realtime client

- Define the wire format in the shared protocol package. [Commands](packages/protocol/src/commands.ts) validate client actions, [events](packages/protocol/src/events.ts) describe server messages and [HTTP schemas](packages/protocol/src/http) live with their respective endpoints. The [realtime client](apps/web/src/realtime) owns connection recovery and subscriptions.
- Keep wire types and lobby state transitions outside the React provider. Each provider owns one store shared by its descendants. Clear private data when the server assigns a new seat or ends the session.
- Use a single request identity for WebSocket commands and pending replies. Retry transient failures with backoff, reject pending actions on disconnect and never replay a move when the page resumes. An expired session or a takeover in another tab requires an explicit restart.
- Keep reply matching separate from state transitions. The server sends action results to multiple recipients, so promises match the initiating request and, for compatibility, its expected action and player.

## Backend server and storage

- Use one reply path for correlated successes and one for correlated failures. Game and social handlers routinely copy the request ID. The authentication failure path drops it. The forfeiting player still needs a direct reply because they leave the room's recipient list.
- Keep public errors attached to their codes or sentinels. The game had a duplicate string lookup alongside its sentinel lookup. Handle compatibility at the error boundary and preserve public messages.
- Make Postgres implement its interfaces directly where signatures already agree. Retain only the identity and lobby serialization adapters. Remove tests that merely run forwarding or unconfigured wrapper branches and use the coverage gates to verify the remaining executable behavior.
- The [room store](apps/server/src/rooms.ts) serializes writes and queues statistics updates. Readers can continue during storage calls. [Room state](apps/server/src/room.ts) validates restored data, [room views](apps/server/src/room-view.ts) select what each viewer can see, and [turn activity](apps/server/src/activity.ts) tracks the previews and submitted plays.
- Keep leaderboard metrics defined once for SQL scoring and render frontend tabs from the frontend contract. Use the storage layer’s issue length limit in the lobby.
- Share player state projection across regular updates and reconnect and use the same active-room lookup for social presence and spectating. Preserve private hands for players and masked hands for spectators.

## Game rules

- Keep the [public game API](packages/game/src/index.ts) stable. [Composition rules](packages/game/src/compositions.ts), [dealing](packages/game/src/deal.ts), [round scoring](packages/game/src/round.ts) and the [discard search](packages/game/src/discard.ts) each have a separate module. [Moves](packages/game/src/move.ts) apply those rules to a turn.
- Use the same game state copy rules for in-memory rollback and atomic play-and-discard. Remove standalone search and copy helpers used only by their own tests. Persisted snapshots validate historical records and have different needs from copying a live state.
- Plan both deal styles before mutating the round. An invalid next-round deal used to clear the existing state, and a dealt win could be scored under the prior round number.
- Give cards one identity comparison and share the opening points threshold between table play and discard search.
- Remove comments that narrate their adjacent implementation. Keep comments for compatibility, protocol behavior, and external constraints.

## Constraints that explain remaining special cases

- Historical lobby and game snapshots lack fields added later. Their readers continue to supply defaults.
- The terminal statistics queue survives room reset and restart. It serializes overlapping players' rating updates and can retry independently when the database is unavailable.
- WebSocket backoff, authentication revalidation and timeouts cover separate connection failure modes.
- A discarded card requires a legal play using that card. The engine retains its search and the frontend preserves the distinction between explicit and inferred joker reclaims.
- Reduced motion, missing animation geometry, duplicate cards, and inactive seats each represent supported inputs or product behavior.
