# Winter Watch — Devpost submission draft

> Draft only. Review and personalize before submitting. Nothing has been submitted to Devpost.

## Inspiration

During a cold snap, snowstorm or power cut, the people most at risk are often the ones nobody has heard from: older neighbours, people living alone, a family whose heating has failed. A street group chat is noisy, and it is hard to tell who has been checked on and who still needs a knock on the door.

Winter Watch gives one street a simple shared picture: who is safe, who needs help, and who has not checked in yet.

## What it does

- **Residents** open a link for their street, choose their home, and tap one large button: **I'm safe** or **I need help**. If they need help, they tick what they need (heating, food, medicine, a lift or a welfare visit) and can add a short note. They can change their answer later. The current street alert is shown at the top.
- **Street coordinators** start or end a cold snap, snow or power cut alert. They see counters, a live Leaflet map with green, red and grey pins, and a list sorted so that help requests come first, then priority households that have not checked in, then everyone else who is not checked in. Coordinators can mark a household as priority, assign a volunteer and share a QR code or link to the resident page.
- **Volunteers** see the households that need help or have not checked in, priority first. They can take a visit, then mark it visited with an optional note. A completed visit only answers the check-in it was made for: if someone asks for help again later, their new request appears as open again.
- The key moment: a resident taps **I need help** on a phone and the request appears on the coordinator's map on another screen without a refresh.
- A **winter safety checklist** at `/prepare` gives practical steps for a cold snap or power cut, and states clearly that in a life-threatening emergency people should call 999.
- The **demo street**, Elm Street (demo), is filled with 12 fictional households, clearly labelled as demo data, including two priority households that have not checked in.

## How it was built

- **Framework:** Next.js 16 App Router with TypeScript, React 19 and Tailwind CSS 4.
- **Database and live updates:** Supabase Postgres with row-level security enabled on every table. The browser never queries Postgres directly: Next.js route handlers validate each request, check that the household belongs to the street, and use a server-only service role key. After each write the server sends a lightweight Supabase Realtime Broadcast signal, and clients re-fetch through the API. Realtime is enabled on `check_ins` and `visits` in the migration as well.
- **Map:** Leaflet with OpenStreetMap tiles, loaded client-side only. No paid map API.
- **Demo mode:** If Supabase keys are not set, the app automatically runs in a clearly labelled demo mode that stores data in `localStorage` and syncs tabs with `BroadcastChannel`. The same live demo works without any backend setup.
- **Tests:** Vitest covers the household status logic, status counts, coordinator sorting, volunteer sorting and alert selection.
- **Deployment target:** Vercel Hobby plan with environment variables set in the project settings. Supabase is used on its free tier.

## Challenges

- **Making live updates useful without exposing private rows.** Realtime Postgres Changes would expose row contents to subscribers under permissive policies. Instead, Realtime Broadcast sends only a "refresh" signal for the street, and every client re-fetches through the validated API. The UI updates live, while row-level security stays default-deny.
- **Designing for someone who is cold, worried and possibly using an old phone.** Resident check-in uses two large buttons, 18–20px body text, high-contrast colours and 48px+ tap targets. Every status is shown with a word and a symbol as well as colour, so red/green colour blindness does not hide an urgent request.
- **A demo that always works.** Building demo mode alongside Supabase meant the hackathon demo does not depend on network access or a hosted database being awake.

## What was learned

- "Not checked in" must be a first-class status. Treating silence as safety is the exact failure Winter Watch is designed to prevent, so a household with no check-in is never counted as safe, and priority unchecked households are ranked above ordinary unchecked ones.
- Live updates are more reliable when the write goes through one validated path and the realtime message is just a hint to re-fetch.
- Accessibility is a product requirement here, not a polish step.

## Tools and AI tools used

- Next.js, React, TypeScript, Tailwind CSS, Leaflet, OpenStreetMap, Supabase, Vitest.
- Lucide icons and QRCode React for icons and the share QR code.
- Supabase Agent Skills (`supabase` and `supabase-postgres-best-practices`) installed under `.agents/skills/`, and the Supabase MCP server configured for Cursor in `.cursor/mcp.json`.
- Built with Freecode, an AI coding agent, for scaffolding, implementation, tests and documentation. All sample households and notes in the demo street are fictional and were written for the demo.

## What's next

- Coordinator sign-in or a coordinator key so a street link alone cannot change coordinator settings.
- Optional SMS or email alerts for coordinators who opt in (not included in this build).
- Real-world testing with a local community group and translation of the resident page.

## Try it

- Demo street: `/s/ELM-DEMO`
- Coordinator dashboard: `/s/ELM-DEMO/coordinator`
- Volunteer view: `/s/ELM-DEMO/volunteer`
- Checklist: `/prepare`
