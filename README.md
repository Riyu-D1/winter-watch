# Winter Watch

**Winter Watch helps a street look after its neighbours during a cold snap, snowstorm or power cut.** Residents tap **I'm safe** or **I need help** from any phone, the street coordinator sees every home on a live map, and volunteers take visits to the people who need a knock on the door.

Built for [**Hackstead: Winterfest**](https://hackstead.devpost.com/) — Winter Emergency Services. Submission deadline: **Sunday 20 December 2026, 22:00 London time (4:00pm CST)**.

> Winter Watch is a coordination tool, not an emergency service. In a life-threatening emergency, call **999**.

## What works

| Page | Path | What it does |
| --- | --- | --- |
| Landing | `/` | One-sentence explanation, three steps, **Join my street**, **Start a street**, and a button to open the demo street. |
| Resident check-in | `/s/[joinCode]` | Current alert, choose or add a home, large **I'm safe** / **I need help** buttons, help checkboxes (heating, food, medicine, a lift, a welfare visit), optional message, confirmation and changing your answer later. |
| Coordinator dashboard | `/s/[joinCode]/coordinator` | Start/end cold snap, snow or power cut alerts; Leaflet map with green/red/grey pins; safe / needs help / not checked in counters; sorted household list; priority toggle; assign a volunteer; QR code and share link; **Reset demo** on the demo street only. |
| Volunteer view | `/s/[joinCode]/volunteer` | Households that need help or have not checked in, priority first. **I'll visit** and **Mark visited** with an optional note. |
| Winter safety tips | `/prepare` | Practical tick-off checklist for a cold snap or power cut, with clear 999 guidance. |

The key demo moment: a resident taps **I need help** on a phone and the request appears live on the coordinator's map on another screen, without a refresh.

A completed visit only answers the check-in it was made for. If a resident asks for help again after a visit, the old visit no longer marks the new request as done, so a volunteer can take it.

## Demo street

`ELM-DEMO` is a fictional street, **Elm Street (demo)**, with 12 sample households around nearby coordinates:

- 4 safe
- 3 need help (one with a visit assigned, one already visited)
- 5 not checked in, **two of them priority households** (Doreen Price and Tom & Jean Ellis)

All sample households, names and notes are fictional and labelled as demo data throughout the app. **Reset demo** on the coordinator page puts the sample street back to its starting state.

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
   - In the Supabase dashboard **SQL Editor**, run [`supabase/migrations/20261218000000_initial_schema.sql`](supabase/migrations/20261218000000_initial_schema.sql), then [`supabase/seed.sql`](supabase/seed.sql); or
   - After authenticating the Supabase MCP in Cursor (below), ask the Cursor agent to apply those two files to project `rgvtvmtrrjqqukxbhugc` and run the security advisors.
3. In **Project Settings → API Keys**, copy the project URL and either the publishable and secret keys or the legacy `anon` and `service_role` keys. Put them in `.env.local` locally or in Vercel's environment variable settings. Never commit them or paste them into chat.
4. Add the values to Vercel for the Production, Preview and Development environments as needed, then redeploy.

The migration creates `streets`, `households`, `check_ins`, `alerts` and `visits`, enables row-level security on every table, revokes table access from `anon` and `authenticated`, grants access to `service_role` only, and adds `check_ins` and `visits` to the `supabase_realtime` publication.

After each write, the server sends a lightweight Realtime Broadcast `refresh` signal using the REST batch endpoint (`POST /realtime/v1/api/broadcast`) with the public key on the `apikey` header. Publishing keys are not JWTs, so the app does not send them as `Authorization: Bearer`. Clients re-fetch through the API, which keeps the live update working without exposing table rows through Realtime.

> **Security note for a real deployment:** there is no coordinator login in this build. Anyone with a street link can use the coordinator and volunteer views, and anyone who can read the resident link can see households on that street. Do not put real sensitive personal or medical information in check-in notes. See "What still needs setting up" below.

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

The Supabase Agent Skills are installed in [`.agents/skills/`](.agents/skills):

- `supabase` — Supabase products, CLI, MCP, RLS and security guidance.
- `supabase-postgres-best-practices` — schema, index, RLS and query guidance.

Reinstall or update them with:

```bash
skills add supabase/agent-skills --skill supabase
skills add supabase/agent-skills --skill supabase-postgres-best-practices
```

Or, in an interactive terminal, run `npx skills add supabase/agent-skills` and choose the skills to install.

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

`npm test` runs Vitest (27 tests in 2 files):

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

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase, Leaflet, OpenStreetMap tiles, Vitest.
- **Libraries:** `@supabase/supabase-js`, `leaflet`, `lucide-react` (icons), `qrcode.react` (share QR code), Fontsource variable fonts (Manrope and Fraunces, self-hosted).
- **Supabase tooling:** Supabase Agent Skills (`supabase` and `supabase-postgres-best-practices`) installed under `.agents/skills/`, and the Supabase MCP server configured for Cursor in `.cursor/mcp.json`. The shared-mode Realtime Broadcast call follows Supabase's REST batch API, and the env variables accept either the new publishable/secret keys or the legacy anon/service-role keys.
- **AI coding tool:** Freecode, an AI coding agent, was used to scaffold the project, write the implementation, tests and documentation.
- **Fictional data:** all demo households, names, messages and coordinator notes were written for the demo and do not describe real people.

## What still needs setting up

- **Supabase login, migration and keys.** The SQL, seed, MCP config (`.cursor/mcp.json`) and Agent Skills are ready, but the Cursor MCP login (`agent mcp enable supabase`, `agent mcp login supabase`, `agent mcp list`) has to be run in Cursor on your machine. After that, apply the migration and seed to project `rgvtvmtrrjqqukxbhugc` and put the project URL plus key pair in `.env.local` and Vercel for shared mode across devices. Without keys the app runs in browser demo mode.
- **Vercel deployment** and setting `NEXT_PUBLIC_APP_URL` to the public URL.
- **Coordinator access control.** This build has no login or coordinator secret; anyone with a street link can open the coordinator and volunteer views. That is a deliberate hackathon simplification and should be added before use with real communities.
- **Rate limiting and abuse protection** on the write endpoints before a public launch.
- **Demo video:** Hackstead asks for a 3–5 minute demo video. The script in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) is ready, but no video has been recorded.
- **Public links:** the submission also needs a live Vercel URL and a public GitHub repository. Neither has been published from this workspace.
- **Devpost submission** has not been made; see [`docs/SUBMISSION.md`](docs/SUBMISSION.md) for a draft.

## Disclaimer

Winter Watch does not replace the emergency services. For a life-threatening emergency, call 999. For urgent medical advice in the UK, call 111. For power cuts, call 105. The safety checklist is general guidance; always follow instructions from the emergency services, your local council and your utility provider.
