# KevAI

React + TypeScript + Vite application with Supabase authentication.

## Build and open

Node 22.12+ (or a supported newer Node version) is needed for development/building:

```sh
npm ci
npm run dev # development server with React Fast Refresh
# Stop the dev server with Ctrl+C before running the following commands.
npm test
npm run build
```

Open `dist/index.html` directly or make a desktop shortcut to it. All JavaScript is bundled inline: no module loader, local web server, or npm process is required to open the page. Run the build again after source changes. The page includes email/password login and a protected welcome screen.

## Clients

Import from `src/api/index.tsx`.

```ts
import { createSupabaseClient, createChatGPTClient, createNbaClient, responseText, resultRows } from './api';
const getAccessToken = async () => undefined; // Replace with your session provider.
const db = createSupabaseClient({
  url: 'https://YOUR_PROJECT.supabase.co',
  publishableKey: 'sb_publishable_REPLACE_ME', getAccessToken,
});
// Example only: these tables/functions are not created by this repository.
const players = await db.select<{ id: number; name: string }>('players', { select: 'id,name', limit: 20 });
await db.rpc('get_player_stats', { player_id: 123 });
// Also available: insert, update, remove, invoke (Edge Functions).
// Filters use PostgREST syntax: { id: 'eq.123' }. Update/remove require a filter.

const chat = createChatGPTClient({ endpoint: 'https://YOUR_GATEWAY/chat', getAccessToken });
const answer = await chat.respond({ model: 'YOUR_MODEL', input: 'Explain this player’s stats.' });
console.log(responseText(answer));

const nba = createNbaClient({ gatewayUrl: 'https://YOUR_GATEWAY/nba/stats', getAccessToken });
const data = await nba.stats('commonplayerinfo', { PlayerID: 2544 });
console.log(data.resultSets.map(resultRows));
```

Every client accepts an optional fetch implementation for tests. Each call accepts AbortSignal; shared requests provide query encoding, JSON bodies, timeouts, HTTP error details (`ApiError.status` / `.data`), empty-response handling, and cancellation. No automatic retries: a paid call or write will not be duplicated silently. Generic TypeScript response types are caller assertions, not runtime schema validation.

## Configuration and backend contracts

API gateway configuration is passed explicitly to the factories. The app configures Supabase Auth from `src/config.tsx` and checks authentication on startup. Never put an OpenAI key, NBA provider secret, or Supabase secret/service-role key in browser code, HTML, localStorage, or git. Supabase publishable keys are intended for browser use; restrict exposed tables/functions using appropriate grants and RLS. The React app uses the Auth service for session acquisition/refresh; standalone clients accept a fresh JWT through getAccessToken.

The game chat uses the authenticated Supabase Edge Function `game-chat`. It calls OpenAI’s Responses API with `web_search` enabled and preserves citation annotations for clickable inline source links. The browser sends only the game context and recent conversation; the server controls the model, instructions, search tool, and output limits.

NBA provider selection is pending. This adapter expects GET `{gatewayUrl}/{endpoint}?parameters`, JSON responses, and NBA Stats `resultSets` for resultRows. A future gateway must allowlist endpoints and parameters, handle upstream headers/rate limits, and keep provider credentials server-side. `nba_api` is a Python package and is not bundled here. Other NBA providers may need a different response adapter. No claims are made that NBA.com supports direct browser calls.

For a double-clicked file, all remote services must permit the local-file browser origin through CORS, including preflight requests and Authorization/apikey headers. Opening the page works offline; live API calls still require internet, configuration and reachable gateways. If your gateway rejects local-file origins, serve the same dist folder over HTTP(S). Do not disable browser security. The backend may run remotely (for example on a Pi or an authenticated hosted function); the frontend remains static.

## Verification

`npm test` runs strict TypeScript checking plus mocked request/adapter tests; `npm run build` builds the standalone HTML. No live services, secrets, paid requests, or database changes are used in these checks.

## References

- https://supabase.com/docs/guides/api/creating-routes
- https://supabase.com/docs/guides/getting-started/api-keys
- https://developers.openai.com/api/reference/resources/responses/methods/create
- https://developers.openai.com/api/reference/overview
- https://github.com/swar/nba_api

## Login

The public configuration in `src/config.tsx` points to the KevAI Supabase project. Sign in with an existing, confirmed Supabase Auth email/password account. This is account authentication, not an email-existence lookup. Select **Create account** to register with an email and matching passwords (at least eight characters; Supabase may enforce stronger requirements). When email confirmation is enabled, confirm using the emailed link, then return to this app and sign in. No session is granted until Supabase verifies it. Existing-account responses deliberately avoid confirming whether an address is registered. Password reset is not part of this screen.

The official SDK handles password sign-in and token refresh. `getUser()` checks the account with the Auth server before protected content renders, and the app revalidates on returning to the tab and token refresh. Sessions are held only in memory, so reload/close requires login again; passwords are cleared after each attempt and never saved by the app. Sign-out uses local session scope. Database helpers use the current session token. Client UI gates are not a security boundary: every data table still needs proper RLS, and future AI/NBA gateways must validate tokens server-side. No tables, grants, auth settings, or existing accounts have been changed.

Auth references: https://supabase.com/docs/reference/javascript/auth-signinwithpassword and https://supabase.com/docs/reference/javascript/auth-getuser

Email links use the project’s configured Supabase Auth Site URL. For a hosted deployment, set that URL to your hosted application; for a locally opened file, return to the file manually after confirmation (the default redirect may point to localhost). Registration must be enabled in Supabase Auth. This change preserves project authentication settings and does not create any accounts or send test emails.

## React project structure

- `index.html` → `src/main.tsx` → `src/App.tsx`: the familiar React entry point.
- `src/pages/AuthPage.tsx`: login/create-account forms.
- `src/pages/DashboardPage.tsx`: verified-user welcome screen.
- `src/components/`: reusable brand, layout, and password input components.
- `src/hooks/useAuth.tsx`: authentication state, session checks, and event cleanup.
- `src/services/auth.tsx`: Supabase authentication functions.
- `src/services/database.tsx`: database client wired to the current user token.
- `src/api/`: shared HTTP, Supabase REST, ChatGPT gateway, and NBA gateway clients.
- `src/styles.css`: presentation styles.
- `src/config.tsx`: public Supabase project configuration.
- `vite.config.tsx`: React development and single-file production build configuration.

Use `npm run dev` while editing. `npm run build` uses Vite with `vite-plugin-singlefile` to inline the production JavaScript and CSS into `dist/index.html`, preserving double-click use without a running npm process. Opening the source `index.html` directly is not supported; use the development server or the built file. Remote API CORS requirements still apply.

## Upcoming NBA games

The dashboard fetches real upcoming matchups for the next seven days, grouped by the viewer’s local calendar date. Cards show home/away teams, local tip-off, and venue. No API key is required. `src/services/games.tsx` first reads NBA.com’s public season schedule, then falls back to ESPN’s public NBA daily scoreboards when NBA.com is blocked or stale. The displayed source identifies the feed in use. Completed, live, cancelled and postponed games are omitted. Responses are cached in memory for five minutes; Refresh games reuses fresh cached data. Loading, empty, error and retry states are included.

These public feeds are not guaranteed APIs and can change or block requests; errors are shown rather than substituting invented games. Both feeds must permit browser CORS for direct local-file use. ESPN’s live JSON schema and daily schedule requests were checked during development; NBA.com returned HTTP 403 in the development environment. No live database changes are required.

## Game details and information cards

Select a game card to open its details view, then use All games to return. `GameDetailsPage.tsx` shows the selected game’s real schedule data. `InformationCard.tsx` supports React content, image galleries, scrollable tables, and optional numeric line graphs (including a readable data list). No player statistics or graphs are invented; the statistics card stays empty until those APIs are connected.

`ChatPanel.tsx` fills the right side on desktop, closes/reopens without losing drafts, and uses a full-screen panel on mobile. Mobile starts with chat closed so the game is visible. Conversation history remains in memory for this game view. Sending a message transmits it and recent conversation to the authenticated OpenAI gateway; nothing is saved to a chat database.

## Web-search chat setup

The backend source is in `supabase/functions/game-chat/`. Each user opens **API settings**, saves their own OpenAI API key, and chooses a web-search-capable model available to their OpenAI account (default `gpt-6.2-astra`). Requests are billed to that user’s OpenAI account. There is no shared `OPENAI_API_KEY` fallback.

The function verifies each caller through Supabase Auth’s `/user` endpoint; `verify_jwt = false` delegates authentication to this explicit server check, not to the browser. Missing/invalid sessions receive 401. Missing keys produce a configuration message. Requests are bounded to recent messages, two tool calls and 3,500 output tokens, with timeouts and no automatic retries. The six-request/minute throttle is best-effort per function instance, not a distributed quota.

The game chat sends game title, scheduled UTC tip-off, venue, and recent conversation. It can research current injuries, lineups, and reliably reported news, while saying when reports cannot be verified. Source citations are displayed as clickable links beside the relevant answer text; no arbitrary response HTML is rendered. Search is available with automatic tool selection; not every message needs a search. Stop response cancels the browser request (upstream work may already have run). Closing chat preserves it; leaving the game discards its history. Failed messages remain visible and the draft is restored for manual retry.

Checks use mocked OpenAI/Auth responses; no real paid search call is made during automated testing. Source: https://developers.openai.com/api/docs/guides/tools-web-search

## Per-user API keys

`auth.users` owns login identities. `public.profiles` stores the preferred model, with owner-only read RLS. `private.user_openai_keys` links a user to an encrypted Supabase Vault secret; no browser role can access this table or the credential RPC. The `user-settings` Edge Function validates the caller with Supabase Auth, then uses the backend service role for status/save/remove operations, always deriving the user ID from that verified token. Status responses include only `configured` and `model`. Blank key input preserves the saved key; replacing/removing clears old Vault secrets. Deleting the auth account cascades through its profile and key mapping and deletes its Vault secret.

The chat function retrieves only the verified caller’s key/model using a service-only RPC. Saved secrets are never sent back to the browser or written into logs. Browser inputs are cleared after save attempts; API keys are not stored in localStorage. Keys are format-checked on save; OpenAI determines validity, model access and available credit on use. Schema setup is documented in `supabase/schema/user-settings.sql` (already applied to the KevAI project; do not rerun blindly). Supabase runtime supplies `SUPABASE_SERVICE_ROLE_KEY`; never expose it in frontend configuration.

## AI information card proposals

Ask a game question in chat, then ask “Put that into an information card.” The model's strict `propose_information_card` tool returns structured text, sources, images, an optional scrollable table, and/or numeric graph data. Graphs require actual known statistics; the tool is instructed to omit unavailable data.

A preview appears in chat. **Yes, add card** saves it and adds it to the current game's main screen. **No** dismisses it without saving. Save failures allow retry; proposal UUIDs prevent duplicate inserts. Proposals themselves are not database writes. Closing and reopening chat keeps its previews; leaving the game discards unconfirmed previews.

Confirmed cards persist in `public.user_information_cards`, linked to the authenticated user and the game ID, title, and a normalized teams/date game key (so NBA/ESPN feed changes do not lose the association). Reopening the game loads the user's cards. RLS restricts reads and inserts to the owner; the database derives the default user ID from the session. Card JSON is validated before preview, save and rendering. Sources/images accept HTTPS URLs, and content renders as React text rather than arbitrary HTML.

Schema: `supabase/schema/information-cards.sql`, already applied to KevAI. Deploy `game-chat` with `index.tsx`, `handler.tsx` and `cardTool.tsx`. Tests cover card validation, confirmation/persistence, the tool schema, and authentication; owner isolation was also checked in a rolled-back database transaction.


## NBA data tools in KevAI chat

The authenticated game-chat Edge Function exposes read-only functions for NBA team stats, player stats and game logs. It makes allowlisted JSON requests server-side, joins requested measure tables by stable entity IDs, and returns tool outputs to OpenAI in a bounded multi-step loop. The model never receives provider credentials or chooses arbitrary URLs. Traditional is the NBA API's Base measure.

By default the service points at `https://stats.nba.com/stats`. This upstream API may reject or time out on cloud-hosted requests. Configure a reachable, authorized NBA Stats-compatible HTTPS gateway using the Edge Function secret `NBA_STATS_GATEWAY_URL` (optional `NBA_STATS_GATEWAY_TOKEN`); it must implement the same read-only endpoint names, parameters and resultSets shape. The gateway token stays server-side. If the official stats request fails and a full-season per-game or totals request covers named teams or the league, KevAI can return a labeled partial ESPN comparison using ESPN's season statistics. The fallback does not reproduce every official NBA metric or rank, and never mixes the two providers into a supposedly complete NBA table.

In Auto mode, the updated frontend advertises native data-card support. The backend builds a sortable table directly from the retrieved dataset with its source links and warnings. HTML mode keeps the existing sandbox and does not execute scripts. Legacy clients can use the data tools but must rebuild to enable wide native sortable previews. The existing card storage size limit is retained; any row truncation is disclosed.

Deploy `game-chat` with `index.tsx`, `handler.tsx`, `cardTool.tsx` and `nbaTools.ts`. No new database schema or API keys are required for the direct NBA and ESPN endpoints. Run `npm test` and `npm run build`; follow the existing deployment workflow for the static frontend.
