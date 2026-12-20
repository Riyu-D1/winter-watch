# Winter Watch

**Winter Watch helps a street look after its neighbours during a cold snap, snowstorm or power cut.** Residents tap **I'm safe** or **I need help** from any phone, the street coordinator sees every home on a live map, and volunteers take visits to the people who need a knock on the door.

Built for [**Hackstead: Winterfest**](https://hackstead.devpost.com/) — Winter Emergency Services. Submission deadline: **Sunday 20 December 2026, 22:00 London time (4:00pm CST)**.

> Winter Watch is a coordination tool, not an emergency service. In a life-threatening emergency, call **999**.

## What works

| Page | Path | What it does |
| --- | --- | --- |
| Landing | `/` | One-sentence explanation, three steps, **Join my street**, **Start a street**, and a button to open the demo street. |
| Resident check-in | `/s/[joinCode]` | Current alert, choose or add a home, large **I'm safe** / **I need help** buttons, help checkboxes (heating, food, medicine, a lift, a welfare visit), optional message, confirmation and changing your answer later. |
| Coordinator dashboard | `/s/[joinCode]/coordinator` | Protected by a 6-digit coordinator PIN (remembered on the device if you choose). Start/end cold snap, snow or power cut alerts; Leaflet map with colour + glyph pins; safe / needs help / not checked in counters; sorted household list; priority toggle; assign a volunteer; collapsible share panel, QR code and link to a printable poster; inline **Reset demo** confirm on the demo street only. On phones the counts, **Needs attention** list and alert controls come before the map. |
| Volunteer view | `/s/[joinCode]/volunteer` | Households that need help or have not checked in, priority first. **I'll visit** and **Mark visited** with an optional note. If someone else already holds the visit, the page says who and offers a refresh. |
| Printable QR poster | `/s/[joinCode]/poster` | A one-page poster for a window or noticeboard: large QR code, join code, three steps and the 999 line. Print-friendly. |
| Winter safety tips | `/prepare` | Practical tick-off checklist for a cold snap or power cut, with progress count, a print button and clear 999 guidance. |

The key demo moment: a resident taps **I need help** on a phone and the request appears live on the coordinator's map on another screen, without a refresh.

A completed visit only answers the check-in it was made for. If a resident asks for help again after a visit, the old visit no longer marks the new request as done, so a volunteer can take it.

## Demo street

`ELM-DEMO` is a fictional street, **Elm Street (demo)**, with 12 sample households around nearby coordinates:

- 4 safe
- 3 need help (one with a visit assigned, one already visited)
- 5 not checked in, **two of them priority households** (Doreen Price and Tom & Jean Ellis)

All sample households, names and notes are fictional and labelled as demo data throughout the app. **Reset demo** on the coordinator page puts the sample street back to its starting state. The demo coordinator PIN is **123456**; a new street gets its own random 6-digit PIN, shown once to the person who created it.

An alert starts a fresh picture: a "safe" check-in made before the alert began no longer counts as safe for that alert (the resident page says "checked in safe before this alert"), and "I need help" always counts. A home with no PIN-hashed street record is *locked*: coordinator changes are refused until a PIN exists (the seed includes one for the demo street).

## Coordinator PIN and privacy

- **Coordinator PIN.** Six digits, stored only as a PBKDF2-SHA-256 hash (`pbkdf2$100000$salt$hash`) — in Supabase via migration `20261218000100_coordinator_pin.sql`, or in `localStorage` in demo mode. The coordinator page shows a PIN gate; "Remember on this device" stores the PIN locally, and **Forget PIN** removes it. API requests carry the PIN in the `x-coordinator-pin` header. A wrong or missing PIN gets `401` with `pin_missing` / `pin_wrong`; a street without a PIN gets `403 street_locked`.
- **What a public snapshot hides.** Without a valid PIN, household notes are omitted and pin coordinates are rounded to three decimal places (about 110 m) so the map does not reveal a front door. With a valid PIN the snapshot carries exact coordinates and notes. In demo mode this filtering happens when the snapshot is built in the browser; the PIN is a courtesy lock, not a security boundary there.
- **Rate limits and capacity.** API routes apply per-instance, in-memory rate limits over a 10-minute window (300 reads, 90 joins, 80 writes, 40 coordinator calls and 10 street creations per IP; keyed by IP and street where it helps). Over the limit returns `429` with `code: "rate_limited"` and `Retry-After`. A street holds at most 200 households (`409 street_full`). In-memory limits reset when a server instance recycles; use a shared store for a multi-instance production deployment.
- **Visit conflicts.** Taking or completing a visit that someone else already holds returns `409` with `code: "taken"` or `"already_visited"` and `heldBy` (the volunteer's name). The holder can still take or complete it, and a coordinator with a valid PIN can reassign or complete any visit.

## Two data modes

Winter Watch chooses its mode automatically at runtime:

- **Shared mode (Supabase configured):** data is stored in Supabase Postgres. The browser never talks to Postgres directly; Next.js route handlers validate requests and use a server-only service role key. After each write the server sends a Supabase Realtime Broadcast `refresh` signal for that street, and every open page re-fetches through the API. This keeps row-level security default-deny while still updating live.
- **Demo mode (no Supabase keys):** data is stored in the browser's `localStorage` and tabs sync with `BroadcastChannel` (plus the `storage` event as a fallback). The app clearly labels this as demo mode. Everything works without any backend setup.

If `fetch("/api/config")` fails, the browser also falls back to demo mode.

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # optional: leave empty for demo mode
npm run dev
```

Open <http://localhost:3000> and choose **Open the demo street**.

To see the live demo in demo mode, open the coordinator dashboard and the resident page in **two tabs or windows of the same browser profile**. Demo data is per browser and does not sync between different devices.

```bash
npm test          # Vitest: status logic, counts, sorting, alerts
npm run typecheck # TypeScript
npm run build     # production build
npm start         # serve the production build
```

## Environment variables

Copy `.env.example` to `.env.local` for local development. Never commit `.env` or `.env.local`.

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Supabase project URL. Used by the browser only to subscribe to Realtime Broadcast signals. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public API key: a publishable key (`sb_publishable_…`) or the legacy `anon` key. Used for the Realtime Broadcast subscription. No table access is granted to `anon`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Server API key: a secret key (`sb_secret_…`) or the legacy `service_role` key. Used by Next.js route handlers to read and write tables. **Never** prefix it with `NEXT_PUBLIC_` or put it in client code. |
| `NEXT_PUBLIC_APP_URL` | Browser + server | Public origin used for the coordinator's share link and QR code, e.g. `https://your-app.vercel.app`. Falls back to the current browser origin when empty. |

Leave the Supabase values empty to run in demo mode. All three Supabase values must be set for shared mode.

Supabase now recommends its newer API keys. Either key style works in the variables above:

- **Publishable key** (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Safe to expose; it acts as the `anon` role, which has no table access here.
- **Secret key** (`sb_secret_…`) → `SUPABASE_SERVICE_ROLE_KEY`. Server only; it acts as `service_role`.

## Setting up Supabase (free project)

1. Create a free project at <https://supabase.com> (the free plan is enough).
2. Create the tables and demo data. Either:
   - In the Supabase dashboard **SQL Editor**, run the migrations in order — [`supabase/migrations/20261218000000_initial_schema.sql`](supabase/migrations/20261218000000_initial_schema.sql), then [`supabase/migrations/20261218000100_coordinator_pin.sql`](supabase/migrations/20261218000100_coordinator_pin.sql) — and then [`supabase/seed.sql`](supabase/seed.sql); or
   - After authenticating the Supabase MCP in Cursor (below), ask the Cursor agent to apply those two files to project `rgvtvmtrrjqqukxbhugc` and run the security advisors.
3. In **Project Settings → API Keys**, copy the project URL and either the publishable and secret keys or the legacy `anon` and `service_role` keys. Put them in `.env.local` locally or in Vercel's environment variable settings. Never commit them or paste them into chat.
4. Add the values to Vercel for the Production, Preview and Development environments as needed, then redeploy.

The migration creates `streets`, `households`, `check_ins`, `alerts` and `visits`, enables row-level security on every table, revokes table access from `anon` and `authenticated`, grants access to `service_role` only, and adds `check_ins` and `visits` to the `supabase_realtime` publication.

After each write, the server sends a lightweight Realtime Broadcast `refresh` signal using the REST batch endpoint (`POST /realtime/v1/api/broadcast`) with the public key on the `apikey` header. Publishing keys are not JWTs, so the app does not send them as `Authorization: Bearer`. Clients re-fetch through the API, which keeps the live update working without exposing table rows through Realtime.

> **Security note for a real deployment:** coordinator actions are protected by a 6-digit PIN, but anyone with the street link can still open the resident and volunteer views and see the public snapshot (names, address labels, statuses, help needs, visit notes — no coordinator notes and only rounded coordinates). Do not put real sensitive personal or medical information in check-in messages or visit notes. See "What still needs setting up" below.

### Supabase MCP in Cursor

The Cursor MCP configuration for the Supabase project is saved at [`.cursor/mcp.json`](.cursor/mcp.json). It points at `https://mcp.supabase.com/mcp` with `project_ref=rgvtvmtrrjqqukxbhugc` and the docs, account, database, debugging, development, functions, branching, feedback and notebooks feature groups.

To enable and authenticate it, run these in this repository on the machine where Cursor is installed:

```bash
agent mcp enable supabase
agent mcp login supabase   # opens the browser to authorise the Supabase project
agent mcp list             # shows the server and its connection status
```

If the `agent` command is not on your PATH, open Cursor → **Settings → Cursor Settings → Tools & MCP**, enable **supabase**, click **Authenticate**, finish the browser sign-in, then reload Cursor if the tools do not appear. To use the same server in every project, copy the `mcpServers` block into `~/.cursor/mcp.json`.

The Freecode workspace used to build this app has no Cursor CLI and no browser sign-in, so those three commands were **not** run here. The MCP endpoint is reachable but returns `401 No access token provided` until you authenticate.

Once connected in Cursor, ask the Cursor agent to apply the migration and seed and run the advisors, for example:

> Use the Supabase MCP server for project `rgvtvmtrrjqqukxbhugc`: apply `supabase/migrations/20261218000000_initial_schema.sql`, then `supabase/seed.sql`, then run the security and performance advisors and report any findings.

Then copy the project URL and keys from the Supabase dashboard into `.env.local` or Vercel. The MCP login does not give this Next.js app its runtime keys.

### Agent Skills

Design and front-end skills are installed in [`.agents/skills/`](.agents/skills):

- `frontend-ui-engineering` — production-quality, accessible, responsive UI.
- `accessibility-engineering` — WCAG 2.2 AA auditing and remediation.
- `unslop` — removes generic AI-looking UI in favour of a deliberate design direction. Adapted from **Damir Sokolovsky**, licensed **CC BY 4.0**; see the credits section.
- `web-design-guidelines` — interface guideline checks.

Update them with `skills add <owner/repo> --skill <id>`.

## Deploying to Vercel (Hobby plan, free)

1. Push this repository (or a branch) to GitHub.
2. In Vercel, **Add New → Project** and import the repository. The Next.js framework preset needs no extra build settings.
3. Add the environment variables above in the Vercel project settings. Leave the Supabase ones empty for a demo-mode-only deployment.
4. Deploy and set `NEXT_PUBLIC_APP_URL` to the deployed URL, then redeploy so QR codes and share links point at it.

A deployment without Supabase keys works, but data is saved per visitor's browser, so it will not share check-ins between a resident's phone and a coordinator's laptop.

## Demo steps (short version)

Full narration and timings are in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md).

1. Open `/s/ELM-DEMO/coordinator` on a laptop. Point out the counters and the 12-home map.
2. Click **Start power cut**. The resident page now shows "Power cut alert for Elm Street (demo)".
3. Open `/s/ELM-DEMO` on a phone (or another window), choose a household that has not checked in, for example 22 Elm Street, tap **I need help**, tick heating and a lift, add a note, and send.
4. Without refreshing, the coordinator map shows that home turn red, the **Needs help** counter rises, and the household moves to the top of the list.
5. Scroll to the priority households that have not checked in (Doreen Price, Tom & Jean Ellis). Toggle priority on another home, or assign a volunteer.
6. Open `/s/ELM-DEMO/volunteer`. Enter a name, click **I'll visit**, add an optional note, then click **Mark visited**. The coordinator dashboard updates live.
7. Click **Reset demo** on the coordinator page to restore the starting sample data.

With Supabase keys configured, the phone and laptop can be different devices. Without keys, use the same browser profile.

## Project structure

```text
src/
  app/
    page.tsx                         Landing page
    prepare/page.tsx                 Winter safety checklist
    s/[joinCode]/page.tsx            Resident check-in
    s/[joinCode]/coordinator/page.tsx
    s/[joinCode]/volunteer/page.tsx
    api/config/route.ts              Reports demo or supabase mode
    api/streets/...                  Validated JSON write endpoints (Supabase mode)
  components/                        Header, map, alert banner, demo banner, states
  lib/
    status.ts                        Status, sorting, counts, alert helpers (+ status.test.ts)
    demo-store.ts                    Browser demo store + BroadcastChannel
    demo-seed.ts                     Demo street and snapshot builder
    adapter.ts                       Data-mode-aware client operations
    validation.ts                    Input validation shared by demo + API
    supabase/                        Server client, snapshot loader, lookups
supabase/
  migrations/20261218000000_initial_schema.sql
  seed.sql
.cursor/
  mcp.json                           Supabase MCP config for Cursor (needs Cursor login)
.agents/
  skills/                            Supabase Agent Skills (supabase, supabase-postgres-best-practices)
docs/
  DEMO-SCRIPT.md
  SUBMISSION.md
```

## Tests

`npm test` runs Vitest (**81 tests in 8 files**): `status.test.ts` (31), `demo-store.test.ts` (14), `api.test.ts` (10: route validation, PIN responses, 429 rate limits, 409 visit conflicts, 403 locked streets), `validation.test.ts` (8), `pin.test.ts` (7), `rate-limit.test.ts` (4), `household-filter.test.ts` (4: resident search/filter threshold) and `snapshot-privacy.test.ts` (3: notes omitted, coordinates rounded, unlocked snapshot unchanged). The original two files cover:

`src/lib/status.test.ts` covers the pure logic in `src/lib/status.ts`:

- household status derivation, including that a priority household with no check-in is never "safe"
- demo street counts and the two priority unchecked households
- coordinator ordering: needs help → priority not checked in → other not checked in → safe, newest help first
- volunteer ordering: every priority household before non-priority ones (unchecked priority ahead of ordinary help requests), open before assigned, completed last, safe homes excluded unless assigned
- snapshot building: latest check-in wins, and a visit completed before a newer help request no longer counts (including an exact same-millisecond tie)
- alert selection and titles

`src/lib/demo-store.test.ts` covers the browser demo flow end to end without a browser:

- resetting and seeding the demo street
- checking in, changing your answer, and input validation
- starting, replacing and ending alerts
- assigning a volunteer, marking a visit visited, and taking a fresh request after an older visit
- toggling priority, creating a new street, adding homes, and refusing to reset anything but the demo street

## Tools and AI tools used

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase, Leaflet, OpenStreetMap tiles, Three.js, Vitest.
- **Libraries:** `@supabase/supabase-js`, `leaflet`, `lucide-react` (icons), `qrcode.react` (share QR code), `three` (landing hero scene), Fontsource variable fonts (Manrope and Fraunces, self-hosted).
- **Design direction:** "lit windows on a cold street" — Fraunces headings, Manrope UI, navy/frost/amber, warm paper-white surfaces. Status is always colour + glyph + word; 999 guidance stays visible; demo data is labelled.
- **Landing hero (Three.js) and reactive snow:** both are original code written for Winter Watch using only Three.js primitives and the Canvas 2D API; no third-party snippets were copied. `three` is MIT licensed (© three.js authors). A web search for existing open-source patterns was attempted this session but the search tool was unavailable, so no external pattern is credited or used.
  - Hero: low-poly street at dusk with warm lit windows, one-draw-call snow particles and subtle pointer/tilt parallax. The scene is lazily imported after first paint (and skipped on `saveData`), pixel ratio is capped at 1.75 (1.5 on narrow canvases), there are no shadows, flake count halves on small screens or ≤4 cores, the animation loop runs only while the card is on screen and the tab is visible, and reduced motion shows one static frame. If WebGL is missing, the import fails or the context is lost, the server-rendered SVG illustration stays in place with no layout shift.
  - Snow dusting: a single `pointer-events: none`, document-sized `position: absolute` canvas (scrolls naturally under the sticky header with zero scroll lag) runs a heightmap physics simulation on elements marked `data-snow` (5–10px sculpted drifts with cool-blue underside shading and crest highlight for contrast on both paper-white and navy cards). Ambient snowflakes fall with gravity, wind and turbulence and deposit snow on impact; pointer brushing displaces snow into real falling particles that can settle on lower cards; angle-of-repose relaxation slumps brushed edges; snow slowly regrows. Only the viewport band is redrawn each frame for 60fps; DPR is capped at 1.5; reduced motion renders one static pass with no loop; hidden in print.
- **Icons and share image:** generated once with [`scripts/generate-images.mjs`](scripts/generate-images.mjs) (uses `sharp` via `npm install --no-save`, not a project dependency); the PNGs in `public/` are committed.
- **Supabase tooling:** Supabase Agent Skills (`supabase` and `supabase-postgres-best-practices`) installed under `.agents/skills/`, and the Supabase MCP server configured for Cursor in `.cursor/mcp.json`. The shared-mode Realtime Broadcast call follows Supabase's REST batch API, and the env variables accept either the new publishable/secret keys or the legacy anon/service-role keys.
- **AI coding tool:** Freecode, an AI coding agent, was used to scaffold the project, write the implementation, tests and documentation.
- **Fictional data:** all demo households, names, messages and coordinator notes were written for the demo and do not describe real people.

## What still needs setting up

- **Supabase login, migration and keys.** The SQL, seed, MCP config (`.cursor/mcp.json`) and Agent Skills are ready, but the Cursor MCP login (`agent mcp enable supabase`, `agent mcp login supabase`, `agent mcp list`) has to be run in Cursor on your machine. After that, apply the migration and seed to project `rgvtvmtrrjqqukxbhugc` and put the project URL plus key pair in `.env.local` and Vercel for shared mode across devices. Without keys the app runs in browser demo mode.
- **Vercel deployment** and setting `NEXT_PUBLIC_APP_URL` to the public URL.
- **Coordinator PIN limits.** Coordinator actions need a 6-digit PIN, but the resident, volunteer and public snapshots are open to anyone with the street link, and in demo mode the PIN is only a browser-side courtesy lock. Rate limits are in-memory per server instance. Add accounts or a hosted shared rate-limit store before use with real communities.
- **Accessibility audit:** checked at source level (focus styles, labels, live regions, reduced motion, 360px and zoom-friendly layouts); no automated axe/pa11y run or screen-reader test was possible in this workspace.
- **Landing hero 3D and snow** were verified by typecheck and production build, not in a real browser (no WebGL or pointer testing was available here). The static SVG fallback is server-rendered, so the hero is complete without them.
- **Demo video:** Hackstead asks for a 3–5 minute demo video. The script in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) is ready, but no video has been recorded.
- **Public links:** the submission also needs a live Vercel URL and a public GitHub repository. Neither has been published from this workspace.
- **Devpost submission** has not been made; see [`docs/SUBMISSION.md`](docs/SUBMISSION.md) for a draft.

## Disclaimer

Winter Watch does not replace the emergency services. For a life-threatening emergency, call 999. For urgent medical advice in the UK, call 111. For power cuts, call 105. The safety checklist is general guidance; always follow instructions from the emergency services, your local council and your utility provider.
