@AGENTS.md

# PKM Capture Layer — Standing Orders

## What this app is
A personal save-for-later / inventory tool, Sublime.app-inspired. The primary journey is: paste a link, done; a note, quote, tags and depth are optional. Saved links wait in the **Inbox** until the user picks a depth (DB column `depth_flag`, values `surface`/`deep`), shown in the UI as **Surface** (skim / engage via chat) or **Deep Dive**. Sorting is the user's choice and never automatic. The MCP tools still use `reference`/`deep_dive` as their enum values — that's an API contract, don't rename it.

### Screens (redesigned 2026-12-15)
`app/(app)/layout.tsx` checks the login and wraps three pages in one shared shell:
- `/inbox` (default): links and X bookmarks with no depth, newest first, grouped by day, then source. Notes never appear here.
- `/library`: everything saved, including `feed_hidden` notes, with search and filters.
- `/notes`: folders and documents. `?folder=<id|general>`, `?note=<id>`, `?title=<title>` (`[[links]]`).

`/dashboard` and `/folders` redirect here (`next.config.ts`), query string included.
- `components/app/AppData.tsx` holds the only client copy of items, tags and folders, plus **every mutation**. Views read it with `useAppData()`; don't fetch or write from a view. Changes show at once and revert with a message if saving fails.
- It loads all items once via `/api/articles?feed=1&all=1`. That route lists its columns (`LIST_COLUMNS`) to leave out large search text: a new column the UI needs must be added there. It also pages past Supabase's silent 1000-row limit.
- Filtering, grouping and Inbox rules are pure functions in `lib/library.ts` (tested). Filters and the open item live in the URL (`components/app/useUrlParams.ts`).
- `components/app/send.ts` is the fetch wrapper. An expired login answers API calls with a redirect to the login page, which it reports as an error rather than success.
- **Source** is separate from topic tags: `lib/itemSource.ts` works it out from `source`, `domain` and `articles.origin` (migration 0011, additive). `origin = 'substack'` marks Substack posts on custom domains. The stored "Substack" tag was left alone.


### Purge, source and tags (2026-12-15)
- **Purge is always recoverable.** It sets `articles.deleted_at` (migration 0012, `lib/purge.ts`); `/purged` restores items or deletes them forever, only when the user asks. **Any new query that lists items must add `.is("deleted_at", null)`**, or purged items reappear. Saving a purged link again restores it, and X sync still counts purged bookmarks as known so they don't come back. The old `status = 'purge'` and `purged_at` columns are unused leftovers.
- A source with 10+ Inbox items on one day collapses to one row (`COLLAPSE_AT` in `lib/library.ts`).
- The stored "Substack" tag is hidden as a topic (`isSourceTag` in `lib/tags.ts`) and shown as a source. `tagLabel` drops "AI - " when a tag sits under AI. Stored names never change.
- Keys J/K, D, S, P, U and O: `lib/shortcuts.ts` decides when they apply, `components/app/useListTriage.ts` what they do.

Sections below that mention the feed, dashboard or `DashboardClient` describe behavior from before this redesign; the data rules in them still hold.

### Gmail/Twitter ingestion is now dormant, not deleted
Per explicit user decision on 2026-11-09: the feed should only ever show links the user adds themselves, not auto-pulled TLDR/Twitter content. The Gmail OAuth + TLDR parser (`lib/gmail.ts`, `lib/parseTLDR.ts`, `/api/auth/gmail*`, `/api/sync/gmail*`) and Twitter OAuth + sync (`lib/twitter.ts`, `/api/auth/twitter*`, `/api/sync/twitter`) are all still fully intact and functional — they are just no longer wired into any UI (no connect/sync buttons exist anymore in `DashboardClient`). Historical TLDR/Twitter rows already in `articles` were **not deleted**; they're simply excluded by the `source = 'manual'` filter the dashboard always applies. If this ever needs to come back, the backend needs no changes — only new UI wiring.

**Do not reintroduce the old auto-purge/auto-delete logic.** `/api/articles` (GET) used to silently mark pending articles as `purge` after 2 weeks and hard-delete `purge`d rows after 24 hours — that logic has been removed entirely. The user explicitly does not want anything they save ever auto-deleted. If a future change needs cleanup behavior, it must be an explicit user-triggered action, never automatic.

### X (Twitter) bookmarks are back in the feed — likes are not (2026-11-21)
Per explicit user request, this partially reverses the 2026-11-09 dormancy below
for **bookmarks only**. The feed query is now `/api/articles?feed=1` =
`source = 'manual' OR (source = 'twitter' AND tweet_type = 'bookmark')`, sorted
by `last_captured_at`. **Liked tweets must never appear in the capture UI** —
the user may later want them in the DB for an AI librarian to keep/purge, but
not shown. Likes are not synced at all unless `TWITTER_SYNC_LIKES=1` is set;
if it is, they land as `tweet_type = 'like'` and the feed query still excludes
them.
- All sync logic lives in `lib/twitter.ts` (`syncTwitter`), Next-free and
  client-agnostic like `lib/capture.ts`. It runs (a) on every dashboard load
  via `POST /api/sync/twitter` (throttled to 1/min; `?force=1` from the "Sync X"
  header button skips that), and (b) **inside `captureItem()` before every
  manual capture** (`syncTwitterQuietly`, 6s cap, errors swallowed).
- Why (b) matters: the X API gives no bookmark *timestamp*, only order. The
  user wants strict chronology across bookmarks and links ("bookmark, then
  Substack link, then bookmark" must show in that order). Because every
  capture syncs first, any bookmark made before a capture is stored before
  that capture's timestamp, so stamping a newly-seen bookmark "now" is
  correct. See `estimateBookmarkTimes`: "live" mode = now minus 1ms per list
  position; "backfill" mode (first sync, or previous sync >7 days old) uses
  the tweet's own post time, forced non-increasing in API order and floored
  above the previous sync. Tested in `tests/lib/twitter.test.ts`.
- Bookmark rows: `link` is the tweet URL (`x.com/<handle>/status/<id>`), not the
  external article it links to (that goes in `extracted_text` with the tweet
  text + author, so search finds it). Dedup is by `tweet_id` with a partial
  unique index `(user_id, tweet_type, tweet_id) where source='twitter'`
  (migration 0008). Rendering: `components/TweetContent.tsx` — live react-tweet
  embed via `/api/tweet/[id]`, falling back to the stored text/author if the
  embed can't load.
- The ~150 bookmark/like rows synced in Aug 2026 were gone by 2026-11-21 (only
  1 `like` row survived — almost certainly the old auto-purge), so the first
  sync after this change is a backfill (up to 200 most recent bookmarks).
- Twitter refresh tokens **rotate**: `validAccessToken` persists the new one on
  every refresh. If sync starts failing with a refresh error, the header shows
  "Reconnect X" → `/api/auth/twitter`.

### Standalone notes in the feed (2026-12-14)
Per user request, the feed also holds notes they write in the app, mixed in with links.
- A note is an `articles` row with `source = 'note'`, `link` null, and its **Markdown
  body in `personal_notes`** (migration 0009), so tags, search and delete work unchanged.
- `lib/notes.ts` (`createNote`/`updateNote`) is the **only** place notes are written:
  `/api/notes`, `/api/notes/[id]` and the MCP tools all call it. It also exports
  `FEED_FILTER`/`ARTICLES_FILTER`, the shared definition of what the feed shows.
- Title is optional. Without one, `headline` is derived from the first line of the body
  (`lib/noteTitle.ts`) and the card hides it; it re-derives when the body changes.
- Editing a note **keeps its place in the feed** (user decision): `updateNote` sets
  `note_edited_at` and never touches `last_captured_at`.
- Notes have no read state or depth. Any Status/Depth filter therefore hides them, and
  those toggles disappear under **Show: Notes** (`?kind=article|note`; X bookmarks count
  as articles).
- The editor is described under "Live note editor" below.
- MCP: `create_note`, plus `search_saved_items` `kind`, and `update_saved_item` edits notes.

### Live note editor and note history (2026-12-16)
A note opens as one always-editable page (`components/app/NotePage.tsx`, Tiptap editor in
`components/editor/`). There is no edit popup and no preview. **Markdown in
`personal_notes` is still the only stored format.**
- **Editing never reformats what you didn't touch.** `lib/editor/noteDoc.ts` splits a note
  into top-level blocks, remembers each one's source, and writes untouched blocks back byte
  for byte. An edited block is re-rendered and checked by two parsers. Markdown the editor
  can't show (images, footnotes, HTML) becomes a `verbatim` block holding its source. Don't
  replace this with Tiptap's own Markdown output: it escapes `[[links]]` and changes bullets.
  New node types go in `lib/editor/schema.ts`.
- **Opening a note never writes.** `lib/editor/noteSaver.ts` (no React, heavily tested) does
  autosave, drafts in localStorage (`capture-note:<id>`, `lib/editor/drafts.ts`), retries
  and conflicts.
- **Conflicts**: `articles.note_revision` (migration 0013) goes up on every change to a
  note's title or text, by a DB trigger, whoever made it. The app sends `base_revision`;
  a newer stored revision gives a 409 and the user picks. Callers that omit it (MCP) still
  work. Never save a note in a way that bypasses `updateNote`.
- **History**: the same trigger copies the replaced text to `note_versions`, at most once
  per 10 minutes per note. `keep_current: true` forces a copy (restore, "Keep mine", MCP
  edits). Nothing prunes it.
- **One title**: a first `# Heading` that repeats the title is hidden (`noteText.ts`) and
  leaves the stored text at the first real edit. No data was migrated for this.
- New notes get their id in the browser, so a retried save can't create two.
  `note_revision = -1` (`NOT_SAVED`) marks a note that exists only on this device so far.

### Folders and nested tags (2026-12-15)
Folders are browsed at `/notes` (`components/app/NotesView.tsx`).
Migration 0010. Pure tree helpers: `lib/folderTree.ts`; all folder writes: `lib/folders.ts`
(shared by `/api/folders*`, `/api/articles/folder` and the MCP tools).
- An item is in **at most one** folder (`articles.folder_id`). Null = **General**, which
  is a view, not a row. Folders and tags are independent on purpose: never derive one
  from the other.
- Deleting a folder deletes its subfolders but **never an item**; items fall back to
  General (FK `on delete set null (folder_id)`). No MCP tool deletes folders.
- `articles.feed_hidden`: kept out of the feed but visible in Folders and search. Set on
  the notes imported from Drive; the first text edit (`updateNote`) clears it and puts the
  note at the top of the feed. Moving or tagging doesn't count as an edit.
- **Nested tags**: `topics.parent_id`. The name carries the hierarchy: inserting
  "AI - Models" nests it under "AI" via a DB trigger, so every tag-creating path gets it.
  Filtering by a parent includes its children (feed and MCP), and `/api/topics` counts do too.
- `[[Note title]]` in any note links to it (`lib/wikiLinks.ts` → `/notes?title=…`).

### Read state + title editing
`articles.read_at` (null = unread; migration 0008). Toggled per card
(`○ Unread` / `✓ Read` in the ⋯ menu), via
`/api/articles/triage` `{ read: boolean }`. Status and Depth are Library filters;
combined, they answer "deep dives I've done" (Read + Deep Dive) vs "want to deep dive"
(Unread + Deep Dive). Notes have neither, so either filter hides them.

### Date groups
Lists are grouped by local day of `last_captured_at` (the sort key — a re-shared link
moves to the day it was last captured) via `lib/feedDates.ts` `groupByDay()`.

Read items are **not** dimmed (user request 2026-12-14); the small line above the title says "Read". Titles are edited from
⋯ → Edit title; the MCP `update_saved_item` tool also takes `title` and `read`,
and `search_saved_items` now covers bookmarks and accepts `read`.

### Link metadata + search
Manual captures go through `lib/linkMetadata.ts` (best-effort og:title/description/image fetch + a crude HTML-strip "extracted text", not a real readability algorithm) at save time (`/api/articles/upload`, despite the legacy path name, is the capture endpoint). Migration `0005_streamline_capture_fields.sql` added `og_image_url`, `og_description`, `domain`, `extracted_text`, and a generated `search_vector tsvector` + GIN index; `/api/articles?q=` uses `textSearch` against it.

### Quotes, canonical-URL dedup, and merge-on-recapture (added 2026-11-11)
- `lib/capture.ts`'s `captureItem()` is the **only** place manual captures are
  written — `/api/articles/upload`, `/api/capture` (below), and the MCP
  server's `capture_saved_item` all call it. Don't add another insert path;
  extend `captureItem` instead.
- Dedup key is `articles.canonical_url` (`lib/canonicalUrl.ts`), not the raw
  `link` — it strips tracking params, fragments, `www.`, scheme, trailing
  slash, and rewrites `twitter.com`/`youtu.be` to their canonical form.
  Partial unique index: `(user_id, canonical_url) where source = 'manual'`.
  A link that already resolves to an existing item **merges** instead of
  creating a duplicate: note appends with a `[Mon D, YYYY]` (America/New_York)
  date stamp (never overwrites), a quote inserts into `highlights` (silent
  no-op if it's a dupe of an existing quote on that article), tags union,
  `depth_flag` is set only if currently null (never overridden), and
  `last_captured_at` bumps — which is what the manual feed actually sorts by,
  not `created_at`.
- `highlights` is its own table (quotes), with `articles.highlights_text`
  kept in sync by a DB trigger and folded into `search_vector` alongside
  `headline`/`personal_notes`/`og_description`/`extracted_text`.
- `POST /api/capture` is a **token**-authenticated endpoint (bearer
  `CAPTURE_API_TOKEN`, `crypto.timingSafeEqual`) for the iOS Shortcut (see
  `docs/ios-shortcut.md`) — it has no session cookie, so it's explicitly
  exempted from the redirect-to-`/` check in `lib/supabase/middleware.ts`.
  It uses a service-role client (`lib/supabase/admin.ts`) scoped to whichever
  account `lib/resolveUser.ts`'s `resolveUserId()` picks (same "don't pick
  `users[0]`" logic as the MCP server, now shared).
- `lib/capture.ts` and `lib/resolveUser.ts` type their Supabase client
  parameter as a small structural interface (`SupabaseLike` /
  `AdminSupabaseLike`), not the real `SupabaseClient` class — they're
  imported by both this app and `mcp-server/`'s own separate
  `@supabase/supabase-js` install, and TypeScript's nominal check on that
  class's protected members fails across two different installed copies of
  the same package version. If a similar "protected property" TS error shows
  up on a shared `lib/*.ts` file again, this is why.

### AI framework notes: this app is their home (decided 2026-12-15)
The user chose to edit these notes here. They are a one-time import from Drive into the
`AI` folder; there is no sync, and the Drive copies are left untouched. The recurring
reading-list job is still not built. The earlier context of that
scoping conversation (goal, constraints, options A–D, recommendation) is
in `docs/ai-framework-sync-plan.md`. Read it first if the user brings up
their AI notes, mental model, reading list, or syncing with Google Drive.

### MCP server for AI-agent access
`mcp-server/` is a standalone (not bundled into the Next.js app) MCP server over stdio, for Claude Desktop/Code or any other *local* MCP client. It needs its own `SUPABASE_SERVICE_ROLE_KEY` in `mcp-server/.env` (see `mcp-server/README.md`) — this was blank for a while but is populated now (confirmed working as of 2026-11-16, resolves to `pkmcapturelayer@gmail.com` with real data in ~instant time). The main Next.js app never needed this key itself, since it only ever uses the anon key + RLS.

Read tools: `search_saved_items`, `get_saved_item`, `list_tags`. Write tools (added 2026-11-10, on explicit user request — v1 shipped read-only deliberately): `capture_saved_item` (reuses `lib/linkMetadata.ts` via a relative import — `../../lib/linkMetadata.js` from `mcp-server/src/index.ts` — so capture behavior matches the web app exactly, not a reimplementation), `tag_saved_item`, `update_saved_item`. No delete tool exists on purpose — that stays a human-in-the-UI action.

**Two Google accounts have actually signed into this app**, discovered 2026-11-10 while wiring up the MCP server: `timsweeny17@gmail.com` (1 stray article from initial testing, effectively abandoned) and `pkmcapturelayer@gmail.com` (the account with all the real saved data — this is the one shown signed in throughout this file's examples). `supabase.auth.admin.listUsers()` does not guarantee order, so `resolveUserId()` in `mcp-server/src/index.ts` does NOT just take `users[0]` — it resolves to whichever account actually has saved articles (or `CAPTURE_USER_EMAIL` if set). Don't reintroduce a naive `users[0]` pick here or anywhere else that touches `auth.users` in this project.

`@supabase/supabase-js` (current version) requires a global `WebSocket` just to construct the client, even for code paths that never touch realtime — this throws on Node <22. `mcp-server/src/index.ts` polyfills `globalThis.WebSocket` via the `ws` package before calling `createClient`. If a similar error ever shows up elsewhere (`Node.js detected but native WebSocket not found`), this is why, and the same fix applies.

**Registering the stdio server in Claude Code specifically (done 2026-11-16):** the stdio `mcp-server/` only gets picked up by a Claude Code session if something actually tells *that app* to spawn it — editing `~/Library/Application Support/Claude/claude_desktop_config.json` does **not** do this; that file belongs to the separate, standalone Claude Desktop app, not whatever "Claude Code" / "Code tab" environment this session is (confirmed via `session_connectors_status`/`.mcp.json` tooling — it listed nothing from that file). The actual mechanism is a **project-root `.mcp.json`**, only read at session start (not hot-reloaded — a brand new session in this folder is required to pick up a change). Since this repo is **public** and `.mcp.json` is not gitignored, never put `SUPABASE_SERVICE_ROLE_KEY` directly in it — the committed version here runs the key through a shell wrapper (`sh -c "cd mcp-server && . ./.env && exec npx tsx src/index.ts"`) that sources the already-gitignored `mcp-server/.env` at launch instead, so the secret never lands in a trackable file. If this ever needs rebuilding, keep that indirection.

**Remote HTTP MCP server, built 2026-11-16:** `app/api/mcp/route.ts` is a
second, independent MCP server — Streamable HTTP transport, stateless (a
fresh `McpServer` + `WebStandardStreamableHTTPServerTransport` per request,
`sessionIdGenerator: undefined`), deployed as a normal Vercel route alongside
the rest of this app. It reuses the exact same tool definitions as the stdio
server via the new shared `lib/mcpTools.ts` (`registerPkmTools()`) — both
`mcp-server/src/index.ts` and this route call it with their own
transport-specific `McpServer` instance, so there is only ever one place
tool behavior is defined. Auth is a bearer token (`MCP_API_TOKEN` env var,
same `crypto.timingSafeEqual` constant-time comparison pattern as
`CAPTURE_API_TOKEN` on `/api/capture`) — required because two of the six
tools write. Like `/api/capture`, it has no session cookie, so it's
exempted from the redirect-to-`/` check in `lib/supabase/middleware.ts`.
User resolution reuses `CAPTURE_USER_ID` (if set) / `resolveUserId()` from
`lib/resolveUser.ts`, same as `/api/capture`. Verified end-to-end both locally and against the live Vercel deployment
(`https://pkm-capture-layer.vercel.app/api/mcp`) — `initialize`,
`tools/list`, and a real `tools/call list_tags` round-trip against Supabase
all returned correct data over real HTTP with `MCP_API_TOKEN` set in Vercel
(Production). One snag along the way worth remembering: right after the
first redeploy that added the env var, the endpoint kept 401ing with the
*correct* token — a second redeploy picked it up fine. Root cause unconfirmed
(likely just env-var propagation lag on that particular redeploy, not a bug
in this code), but if `/api/mcp` or `/api/capture` ever 401s right after an
env var change despite the value being correct, try a fresh redeploy before
assuming the code is wrong. **Resolved 2026-11-16 (partially):** Claude's "Add custom connector" UI
(mobile/web) reserves the `Authorization` header for its own OAuth signing —
it will not let you set it manually to a static value, only add custom
headers under other names. So the route also accepts the token via
`X-API-Key: <token>` (same convention Anthropic's own API uses in place of
`Authorization`), alongside the original `Authorization: Bearer <token>`.
**But this only satisfies Claude's initial connector-setup reachability
check, not its requirement to actually invoke tools in a chat** — confirmed
by hitting "needs reconnect" / a silent "sign in" dead-end (no page, no
link) when clicking "Use" with only the header configured. Checked Vercel's
runtime logs for that exact window: **zero requests arrived**, proving
Claude's client refuses client-side before ever calling the server — it
requires a completed OAuth handshake to use tools, independent of any
custom header.

**So a real OAuth 2.1 authorization server was built, 2026-11-16:**
`app/api/mcp/oauth/{register,authorize,token}/route.ts` +
`app/.well-known/oauth-authorization-server/route.ts` +
`app/.well-known/oauth-protected-resource/[[...path]]/route.ts` +
`lib/mcpOAuth.ts` (code/token issuance and verification) + migration
`0007_mcp_oauth.sql` (`mcp_oauth_clients/codes/tokens` tables). The MCP
SDK's own `mcpAuthRouter` was **not used** — it's Express-based (imports
Express's `Response` type directly), which doesn't fit this app's
Web-standard route handlers, so this is a hand-rolled, deliberately minimal
single-user AS:
- Public clients only (PKCE S256, no client_secret) — dynamic client
  registration (RFC 7591) at `/api/mcp/oauth/register`.
- `/api/mcp/oauth/authorize` is a real login page (not a redirect to the
  dashboard's own session) that calls `supabase.auth.signInWithPassword`
  directly — same credentials as the dashboard login, no separate account.
  No consent screen: successfully authenticating *is* the consent decision,
  since this is single-user. Issues a 60s authorization code tied to the
  real authenticated `user.id` — not `CAPTURE_USER_ID`/`resolveUserId()`.
- `/api/mcp/oauth/token` exchanges code+verifier for a 30-day access token
  and 180-day refresh token (hashed at rest in `mcp_oauth_tokens`, looked up
  by hash — no `timingSafeEqual` needed for these, unlike `MCP_API_TOKEN`,
  since a hash-index lookup has no comparable timing side-channel). Refresh
  rotates both tokens and revokes the old pair.
- `app/api/mcp/route.ts`'s auth check tries an OAuth token first (via
  `verifyAccessToken`, which also returns the token's own `user_id`), then
  falls back to the static `MCP_API_TOKEN` path. Keep both: OAuth for
  Claude's actual connector, the static token for curl/testing/other
  clients that don't want to do a browser-based login.
- Verified end-to-end locally including PKCE mismatch rejection, single-use
  code enforcement, and refresh-token rotation+revocation — by inserting a
  code row directly (referencing a real existing user_id) rather than
  creating a throwaway Supabase auth account, since that's an "Explicit
  permission required" action under this environment's safety rules.
- Deliberate simplifications, fine for single-user personal use but not a
  general-purpose AS: no token revocation endpoint, no proactive cleanup of
  expired codes/tokens (same "nothing auto-deletes" stance as the rest of
  this app — expired rows are just ignored at verification time, not
  purged), no scope enforcement beyond passing the string through.

**This stdio server cannot reach the Claude mobile/web app at all** — those run with no local filesystem/process access, so there's nothing for them to spawn or pipe stdio to. Reaching those (plus any other "AI surface" — the user mentioned wanting this from multiple places, not just Claude) requires a genuinely **remote, HTTP-reachable MCP server** (Streamable HTTP transport per the current MCP spec, not stdio/SSE), deployed somewhere public — the natural home is new routes on this project's existing Vercel deployment, reusing `lib/capture.ts` / `lib/resolveUser.ts` directly rather than reimplementing. This needs real auth in front of it before going live, since two of its tools (`capture_saved_item`, `tag_saved_item`, `update_saved_item`) write — a bearer-token scheme is the safe default (same pattern as `CAPTURE_API_TOKEN`), but **whether Claude's custom-connector UI expects full OAuth instead of a static token was unconfirmed as of 2026-11-16** — this needs verifying against the real "Add custom connector" flow before assuming either way holds for every client the user wants to use.

### iOS Shortcut ("Save to Capture") — unresolved, set aside 2026-11-16
After an extremely long debugging session (full history in that night's transcript, not repeated here), the Shortcut built from `docs/ios-shortcut.md` still **does not work reliably** and was explicitly set aside by the user ("too much time spent... optional functionality") rather than kept open. Don't restart by re-walking the same loop; the short version of what's known:

- The *original* failure ("The network connection was lost", no server-side trace at all) was real and was eventually fixed by **deleting and rebuilding the "Get Contents of URL" action from scratch** inside the Shortcut — patching the existing one repeatedly did not work, a full rebuild did. A corporate MDM/configuration profile on the user's iPhone doing traffic inspection was the leading explanation for *that* failure (consistent evidence: identical requests always succeeded instantly from `curl`/this machine, never succeeded from the Shortcut on any network including cellular with Wi-Fi off; a bare GET worked from Shortcuts while POST+`Authorization: Bearer`+JSON body never did). `/api/capture` now accepts **GET** `?token=&url=&text=&quote=&note=` as an alternative to POST specifically as a workaround for this — keep both; POST remains preferred wherever it isn't silently intercepted.
- A **second, different** bug showed up after that fix: the `url` value arriving at the server was sometimes the literal 7-character string `"PageURL"` — the Shortcuts variable's own *name*, not its value. A full line-by-line audit of every action in the Shortcut (screenshots/recordings, not guesswork) found **no visible wiring mistake** — every reference was correctly a variable chip, never typed text. The leading unconfirmed theory is a stale/duplicate Shortcuts variable left over from the many rebuilds that session, which is indistinguishable from the real one in the UI. If this gets picked back up, the recommended next step is **not** another targeted patch — it's deleting and recreating every custom-named variable (`PageURL`, `PageQuote`, `RawText`, `EncodedURL`, `EncodedText`, `EncodedQuote`, `EncodedNote`) under brand-new names never used before in that Shortcut, or abandoning the Shortcuts-app approach entirely for a real native iOS share extension (bigger lift, but sidesteps this whole class of quirk — Sublime.app's working share sheet is almost certainly a native extension, not a Shortcut, which is also why MDM-style restrictions aimed at the Shortcuts app specifically wouldn't apply to it).
- `CAPTURE_USER_ID` (env var) now exists on `/api/capture` to pin the target account directly, skipping `resolveUserId()`'s `listUsers()` call — added because that call was *separately* observed hanging indefinitely (no error, no timeout, requests from the device never completed) for reasons never fully confirmed either. Keep it set; it's a legitimate perf/robustness win independent of the two bugs above, even though pinning it did not fix either one.
- `/api/capture`'s `handleCapture()` still has verbose checkpoint-style `console.log` lines left in from this debugging (look for `[capture] checkpoint ...`) — safe to strip once the underlying Shortcut issue is actually resolved or formally dropped; harmless to leave otherwise.

## Design system
`DESIGN.md` holds the design principles, the tokens (defined in `app/globals.css`) and the
layout rules that prevent past bugs. Read it before any UI change, and update it when a
token or rule changes. `tests/design/tokens.test.ts` checks contrast and field text size.

## Deploying — critical: merging to a feature branch does NOT deploy
Vercel Production is aliased to whatever is newest on **`main`**, not to any feature branch. Pushing commits to a working branch (e.g. one set up for a Claude Code session) only creates a *preview* deployment — production keeps serving the old `main` build until you actually merge into `main` and push that. This caused a real incident (2026-08-25): a full parser-fix session pushed ~10 commits to a feature branch, and the user kept testing against unfixed production code for over an hour before this was caught. If you're verifying a fix is live, don't assume — use the Vercel MCP (`list_deployments`/`get_deployment`) to confirm the deployment aliased to `pkm-capture-layer.vercel.app` actually matches your latest commit SHA before telling the user to test.

## Any new subdirectory with its own package.json must be excluded from the root tsconfig
Hit on 2026-11-09 shipping `mcp-server/`: root `tsconfig.json`'s `include` is `**/*.ts`, so Next's build-time type-check sweeps up *any* `.ts` file anywhere in the repo, including a standalone sub-project with its own dependencies. The build passed locally only because `mcp-server/node_modules` happened to exist from manually running `npm install` there; it's correctly gitignored, so Vercel's clean checkout never has it, and the production build failed with `Cannot find module '@modelcontextprotocol/sdk/...'`. Before trusting a local `npm run build` as proof a new subdirectory-with-its-own-package.json won't break deployment, either add it to root `tsconfig.json`'s `exclude`, or test by temporarily moving that subdirectory's `node_modules` aside and rebuilding.

## Start-of-session sync check — critical: local checkouts go stale silently
`git fetch` updates the remote-tracking ref (`origin/main`) but never moves your local branch. If another session (a different Claude Code window, a worktree, a cloud session) pushed directly to `origin/main` since this checkout was last synced, local `main` just sits there unaware — and any new work gets built on a stale base with no error or warning. This caused a real incident (2026-08-29): a session's local `main` was ~20 commits behind `origin/main` — a full Twitter tweet-metadata schema, tabbed feed UI, TLDR parser fixes, and mobile/OAuth fixes had already been built and deployed by a separate session — and new work was built on the old base, including a second Supabase migration with a schema that duplicated/conflicted with what was already live, before the divergence was caught.

**At the start of any session that will touch code or push commits:**
1. `git fetch origin`, then compare `git log --oneline -5 main` against `git log --oneline -5 origin/main`. If they've diverged, stop and reconcile before writing any code.
2. If local `main` is behind with no local-only commits of value, just sync up: `git reset --hard origin/main`.
3. If local `main` has uncommitted or unpushed work *and* `origin/main` has also moved, don't blindly reset — save local work first (`git checkout -b <descriptive-wip-branch>`, commit there), *then* reset `main` to `origin/main`, then decide what (if anything) from the side branch is still needed on top of the real base.

**At the end of any session:** push finished work to `origin/main` promptly rather than leaving it committed-but-local or sitting on an unpushed feature branch. An unpushed local commit is invisible to every other session and to Vercel — that's the same failure mode as above, just in reverse.

## Environment
- Dev server runs on **port 3001** (3000 is occupied by another project)
- Start it via the `capture-layer-dev` launch config, not `npm run dev` directly
- Auth requires a real browser — OAuth flows cannot be tested headlessly
- **Local Node (20.13.1) is below rolldown-vite's minimum (`^20.19.0 || >=22.12.0`).**
  Hit 2026-11-11 trying to run `npm test`/`npm run build`: npm silently drops
  an `optionalDependency` whose `engines` field the current Node fails (no
  error, no warning beyond EBADENGINE) — so a plain `rm -rf node_modules &&
  npm install` under this Node leaves `rolldown`/`vite` (and `lightningcss`)
  with **no native binding at all**, and everything using them crashes with
  `Cannot find native binding` or a bogus `path.resolve` TypeError inside
  vite's own config loader. Fix: reinstall with a **newer npm** while still
  on this Node — `npx --yes npm@11 install` — which installs the
  engine-mismatched optional deps anyway instead of silently skipping them.
  (A node_modules installed under a *different-arch* Node, e.g. an x64 Node
  via Rosetta, will instead install x64-only bindings that then fail under
  the real arm64 Node — if you see an arch-specific "Cannot find module"
  error instead, that's this, and the same npm-11 reinstall under the
  correct-arch Node fixes it.) This is local-machine-only; Vercel's own
  build containers are unaffected.

## Supabase
- Project ref: `rcxppzrbdvhhkczphudg`
- **Never use `supabase db push`** — we don't have the DB password
- Run all SQL via the Management API (PAT is in `.env.local` as `SUPABASE_PAT`):
  ```bash
  curl -s -X POST "https://api.supabase.com/v1/projects/rcxppzrbdvhhkczphudg/database/query" \
    -H "Authorization: Bearer $SUPABASE_PAT" \
    -H "Content-Type: application/json" \
    -d '{"query": "<SQL here>"}'
  ```
- Returns `[]` for DDL (success), JSON rows for SELECT
- The Supabase MCP is also configured and can be used for queries — confirmed working as of 2026-08-25 (project shows up as "PKM Content Capture Layer"). Prefer it over the curl/PAT flow when available: `apply_migration` for DDL, `execute_sql` for one-off queries/data fixes, `list_tables` to check current schema before writing migrations.
- The Vercel MCP is similarly available for this project (`pkm-capture-layer`, team `tim-sweenys-projects`) — use it to check deployment state/logs instead of asking the user to screenshot the Vercel dashboard.

### `articles` table columns beyond the original schema
- `tweet_type` (`'like' | 'bookmark'`, nullable) — only set for `source = 'twitter'` rows. Required because likes and bookmarks are now separate UI tabs; dedup on sync is scoped to `(link, tweet_type)` so the same tweet can legitimately appear in both.
- `tweet_author_name`, `tweet_author_handle`, `tweet_author_avatar_url`, `tweet_posted_at` — populated from the Twitter API's `author_id`/`expansions=author_id` response, used by `TweetCard` for the tweet-style rendering.
- **150 pre-2026-08-25 Twitter rows were backfilled to `tweet_type = 'like'`** since the old sync code merged likes+bookmarks before storage with no discriminator — there was no way to recover which were actually bookmarks. If the user reports a specific tweet showing under the wrong tab, that's why; it's a one-time, non-reversible assumption, not a bug in current sync logic.

## Key architectural decisions
- **Gmail OAuth**: Custom direct Google OAuth at `/api/auth/gmail` — NOT Supabase's built-in provider. Supabase doesn't forward `gmail.readonly` scope to `provider_token`, so we implement our own flow.
- **Login (`app/page.tsx`) is now primarily email+password, added 2026-11-11** — the user's work computer sometimes blocks Google services, so a login that doesn't depend on Google was the explicit ask. `supabase.auth.signInWithPassword` is the primary path; "Continue with Google" (`supabase.auth.signInWithOAuth`) is kept as a secondary option, not removed — same "don't delete functionality" rationale as the Gmail/Twitter dormancy above. "Forgot password / set a password" calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: '{origin}/auth/callback?next=/auth/update-password' })`; the existing `/auth/callback` route handles the `code` exchange for *any* flow (OAuth, recovery — both land there with a `?code=`), so it needed no changes beyond already supporting `?next=`. `app/auth/update-password/page.tsx` is a client page that calls `supabase.auth.updateUser({ password })` once the recovery session is live. This works for the existing Google-only accounts too — Supabase's reset-password flow sets a password on the existing `auth.users` row by email, it doesn't require one to already exist, so `pkmcapturelayer@gmail.com` keeps all its saved data when a password is added.
- **Login page goes through Supabase's built-in OAuth, a different path from the custom Gmail-scope flow above.** It passes a dynamic `redirectTo: ${window.location.origin}/auth/callback`, but **Supabase silently ignores `redirectTo` if the URL isn't in its own allow-list** (Supabase Dashboard → Authentication → URL Configuration → Site URL / Redirect URLs) and falls back to the configured Site URL instead. This is independent of `NEXT_PUBLIC_APP_URL` and Google Cloud Console's authorized redirect URIs — all three (Google Console, Vercel env var, Supabase URL Configuration) must list the deployed URL, or login silently redirects back to `localhost`. Diagnose via DevTools Network tab: check the `redirect_to` param on the `.../auth/v1/authorize` request, then the `Location` header Supabase returns after the Google callback. (As of 2026-11-11 `uri_allow_list` is actually empty in this project's auth config — redirects to the Site URL's own origin work anyway, so this has never bitten in practice, but a redirect to any *other* origin, e.g. localhost during local dev, would need adding there first.)
- **Twitter OAuth**: OAuth 2.0 PKCE, manual implementation. Requires ngrok (or a deployed URL) for the callback — Twitter rejects `http://localhost` callbacks for web apps.
- **TLDR classification**: Done via `utm_source` in the email HTML body (`tldrai` → `tldr_ai`, `tldrnewsletter` → `tldr`), not the subject line — TLDR changed their subject format in 2026.
- **TLDR tracking URLs**: All links are wrapped in `tracking.tldrnewsletter.com/CL0/<encoded-url>/` — must be decoded before filtering or storing.
- **TLDR articles can route through `links.tldrnewsletter.com/<code>` shortlinks, not just the publisher's own domain.** This is NOT an internal/admin TLDR link — do not add it to `SKIP_PATTERNS`. It was wrongly skip-listed as of 2026-08, which silently dropped real articles (confirmed via real fixture: "Grok Bot is now included with more plans," "Verifiable Domains Will Eat The World," "OpenAI temporarily cuts GPT-5.6 Sol API pricing" were all missing from parser output because of this).
- **Each TLDR article/sponsor item is wrapped in a consistent `<td class="container" style="padding: 15px 15px;">` block.** The parser splits on this marker and only treats the *first* `<a>` in each block as the headline — sponsor copy often contains multiple inline CTA links (e.g. "Try Wispr Flow Free →", "Download Flow") that are not separate articles.
- **TLDR renames its own section headers periodically.** As of the 2026-08-24 issue, TLDR AI's "Research & Innovation" section is now titled "Deep Dives & Analysis," and "Engineering & Resources" is now "Engineering & Research" (Resources→Research). `SECTION_PATTERNS` in `parseTLDR.ts` matches both old and new wording per section. If a section silently stops being detected again, check for another wording change before assuming it's a structural (emoji/length-cap) bug.
- **Middleware**: Uses `proxy.ts` with `export function proxy()` — `middleware.ts` is deprecated in this Next.js version.

## After any parser change
Always: clear TLDR articles from the DB, then trigger a fresh sync to verify with real data.
```sql
DELETE FROM articles WHERE source IN ('tldr', 'tldr_ai');
```

## Article sort order
`newsletter_date DESC, source ASC (tldr before tldr_ai), order_index ASC, created_at DESC`

## Known issues (as of 2026-08-25)
Issues 1 and 2 below (sponsor leakage, section ordering) were root-caused and fixed against a real TLDR AI fixture (`tests/fixtures/tldr-ai-2026-08-24.html`) — see git history on `lib/parseTLDR.ts` for the fix and `tests/lib/parseTLDR.test.ts` for coverage. The actual root causes were different from the original hypotheses documented here previously:
- Sponsor leakage was a regex typo: `/\(sponsored?\)/i` only made the trailing "d" optional, so it required literal "(Sponsore)" or "(Sponsored)" and never matched the real-world "(Sponsor)" label. Fixed to `/\(sponsor(?:ed)?\)/i`.
- Section detection failures were TLDR renaming section headers (see architectural decisions above), not emoji prefixes or the 80-char length cap on section markers — that cap was never actually the problem in the one real case investigated.
- A separate, previously-undiagnosed bug (`links.tldrnewsletter.com` wrongly in `SKIP_PATTERNS`) was also found and fixed — this was likely the real cause of "Big Tech & Startups missing entirely" and other reports of real articles disappearing.
- Still needs a TLDR (main, non-AI) real fixture to confirm the "Big Tech & Startups" section and order_index-starts-at-1 symptom are actually resolved there too — the AI fixture doesn't have that section.

Twitter integration is fully working as of 2026-08-25 (connect, sync, likes/bookmarks tabs) — the credentials-empty issue from earlier is resolved; the token exchange also needed a `Basic` auth header (confidential client) that the original code was missing.

## Sync windowing (both Gmail and Twitter)
- **Gmail**: `/api/sync/gmail` derives its "since" cutoff from `MAX(newsletter_date)` in the `articles` table, not from `user_integrations.last_synced_at`. This is deliberate — tying it to `last_synced_at` meant clearing `articles` for parser verification (the routine workflow above) without also resetting that timestamp caused the next sync to fetch almost nothing. Deriving from the data itself means "clear the table" always means "next sync refetches everything," with no second field to remember.
- **Twitter**: likes/bookmarks are fetched already in most-recent-first order from the API; each sub-tab sorts by `created_at DESC` (DB insertion order), which is sufficient to preserve "order liked/bookmarked" now that likes and bookmarks insert into separate lists instead of being interleaved. First sync caps at 100 likes / 50 bookmarks to avoid a huge backfill; later syncs pull a smaller batch (25 each) and rely on `(link, tweet_type)` dedup.

## Mobile
- `app/layout.tsx` previously had **no viewport meta export at all** — the app rendered at desktop width on phones and scaled down, which no amount of responsive CSS could fix on its own. Fixed via `export const viewport: Viewport = { width: "device-width", initialScale: 1, ... }`. If mobile layout issues resurface, verify this wasn't reverted before chasing CSS.
- Form inputs/textareas need `text-base` (16px) minimum — anything smaller triggers Safari's auto-zoom-on-focus on iOS.
- Below `md` the app shows one pane at a time with a bottom bar; see "Layout" in `DESIGN.md`.

## Tech debt
- **Google OAuth client is in "Testing" publish status.** Refresh tokens for restricted/sensitive scopes (incl. `gmail.readonly`) issued under Testing status expire after 7 days regardless of use, forcing a full manual reconnect on that cadence — this is a Google policy tied to publish status, not an app bug. `getValidGmailAccessToken` (`lib/gmail.ts`) already auto-refreshes access tokens from the stored refresh token on every sync, so once this is fixed no further code change is needed. Fix: Google Cloud Console → OAuth consent screen ("Google Auth Platform" → Audience) → change Publishing status from Testing to **In production**. Single-user app, so no formal verification is required to do this — the "Google hasn't verified this app" warning will still show on any *new* consent grant (harmless, click Continue), but refresh tokens will stop expiring on the 7-day cycle.

## Agentic workflow instructions
- Drive autonomously toward the stated goal. Surface only blockers that require the user (OAuth clicks, external portal configuration, credential input).
- After fixing the parser: query the DB to verify article counts and section labels before reporting success.
- After any OAuth change: the user must test the connect flow in their real browser — you cannot do this headlessly.
- Prefer the debug endpoint (`/api/sync/gmail/debug`) for inspecting parser output without a full re-sync.
- Use the `?raw=1` param on the debug endpoint to inspect raw email HTML when diagnosing section detection issues.
