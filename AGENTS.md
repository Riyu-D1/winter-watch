# Project notes

freecode reads this file before every change. Add anything it should always remember about this project.

## Winter Watch (Hackstead: Winterfest 2026)

- Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Supabase (free), Leaflet + OpenStreetMap tiles (no paid map API). Deployment target: Vercel Hobby.
- Commands: `npm install`, `npm run dev`, `npm test` (Vitest, 27 tests), `npm run typecheck`, `npm run build`, `npm start`.
- Never commit or print secrets. `.env.example` lists the four variables with empty values; real values go in `.env.local` or the host's settings. Never ask for secrets in chat.
- Data modes: with all three Supabase values set the app uses shared mode (server-only service role in API routes + Realtime Broadcast "refresh" signals); otherwise it falls back to browser demo mode (localStorage + BroadcastChannel). There are no public RLS policies; do not add client-side table access.
- Demo street: join code `ELM-DEMO`, 12 fictional households (4 safe, 3 need help, 5 not checked in with 2 priority). `Reset demo` must only work on the demo street. Never present demo data as real.
- Domain rules live in `src/lib/status.ts`: not-checked-in is never safe; coordinator order is needs help → priority unchecked → other unchecked → safe; volunteer order is priority first; a visit older than the latest check-in does not count.
- No coordinator login yet (documented limitation). Do not invent users, usage numbers or testimonials. In a life-threatening emergency, the UI must say to call 999.
- Docs: `README.md`, `docs/DEMO-SCRIPT.md`, `docs/SUBMISSION.md` (draft only — never submit to Devpost or post publicly).
- Repo target: `Riyu-D1/winter-watch`, work on a branch and open a PR into `main` (do not merge). `main` is the default/base branch.
- Supabase MCP (Cursor) is configured in `.cursor/mcp.json` for project ref `rgvtvmtrrjqqukxbhugc`. The server is reachable but needs the user's Cursor OAuth login (`agent mcp login supabase`) before any MCP tool can be used. Never claim the login, migration or seed has run unless it actually did.
- Supabase Agent Skills are installed in `.agents/skills/` (`supabase`, `supabase-postgres-best-practices`). Update with `skills add supabase/agent-skills --skill <id>`.
- Supabase API keys: `NEXT_PUBLIC_SUPABASE_ANON_KEY` may hold a publishable key (`sb_publishable_...`) or legacy anon key; `SUPABASE_SERVICE_ROLE_KEY` may hold a secret key (`sb_secret_...`) or legacy `service_role` key. Send the public key on the `apikey` header, not `Authorization: Bearer`.
