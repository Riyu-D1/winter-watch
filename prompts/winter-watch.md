# Winter Watch — build prompt

Build **Winter Watch**, a working website for the **Hackstead: Winterfest** hackathon. The theme is **Winter Emergency Services**: helping individuals, communities and first responders prepare for, manage and respond to winter emergencies.

Submission deadline: **Sunday 20 December 2026, 22:00 London time** (4:00pm CST).

## What it is

During a cold snap, snowstorm or power cut, neighbours check in on each other.

- A **resident** opens a link for their street, taps **I'm safe** or **I need help**, and can add a short note and what they need (heating, food, medicine, a lift, a welfare visit).
- A **street coordinator** sees a live map and list of every household on the street, coloured by status: safe, needs help, or **not checked in**.
- The coordinator marks who might be struggling, such as older neighbours or people who live alone, so they are checked first.
- A **volunteer** sees the households that need a visit, takes one, and marks it as visited, with an optional note.

The key demo moment: a resident taps **I need help** on a phone, and the request appears live on the coordinator's map on another screen without a refresh.

## Stack

- Next.js (App Router) with TypeScript and Tailwind CSS.
- Supabase for the database and live updates through Supabase Realtime. Use a free project only.
- A free map library such as Leaflet or MapLibre with OpenStreetMap tiles. No paid map API.
- Deploy on Vercel's free Hobby plan.

If Supabase can't be set up, include a clearly labelled demo mode that stores data in the browser and syncs between tabs with BroadcastChannel, so the live demo still works.

## Environment variables

Put these in `.env.example` with empty values:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only, if needed)
- `NEXT_PUBLIC_APP_URL`

Never commit `.env` or `.env.local`, and never print secret values.

## Database

Create tables in a migration file under `supabase/migrations/`:

- `streets`: id, name, join_code, area, created_at
- `households`: id, street_id, display_name, address_label, lat, lng, priority (boolean, for people who may need checking first), notes, created_at
- `check_ins`: id, household_id, status (`safe` or `needs_help`), needs (array of text), message, created_at
- `alerts`: id, street_id, kind (`cold_snap`, `snow`, `power_cut`), message, started_at, ended_at
- `visits`: id, household_id, volunteer_name, status (`assigned` or `visited`), note, updated_at

Enable Realtime on `check_ins` and `visits`.

Use row-level security so the public can only read and write through the app's intended actions. Don't expose phone numbers or private details.

## Pages

1. **Landing page `/`**
   - Explain Winter Watch in one sentence and show three steps: start an alert, neighbours check in, volunteers visit.
   - Buttons: **Join my street** and **Start a street**.
   - Button to open the **demo street**, already filled with sample households that are clearly labelled as demo data.

2. **Resident check-in `/s/[joinCode]`**
   - Choose your household from the list, or add one.
   - Two large buttons: **I'm safe** and **I need help**.
   - If they need help, show checkboxes for heating, food, medicine, a lift and a welfare visit, plus an optional message.
   - Show a confirmation and let them change their answer later.
   - Show the current alert at the top, for example "Power cut alert for Elm Street".
   - Large text, high contrast and big tap targets, because many users will be older.

3. **Coordinator dashboard `/s/[joinCode]/coordinator`**
   - Start or end an alert: cold snap, snow or power cut.
   - Map with a marker for each household: green for safe, red for needs help, grey for not checked in.
   - Counters: safe, needs help, not checked in.
   - List sorted so that needs help comes first, then priority households that haven't checked in, then everyone else who hasn't checked in.
   - Toggle a household as priority.
   - Assign a volunteer to a household.
   - Update live when check-ins or visits change.
   - QR code and share link for the resident page.

4. **Volunteer view `/s/[joinCode]/volunteer`**
   - Households that need help or haven't checked in, with priority first.
   - Buttons: **I'll visit** and **Mark visited**, with an optional note.

5. **Winter safety tips `/prepare`**
   - Short, practical checklist for preparing for a cold snap or power cut.
   - Say clearly that in a life-threatening emergency people should call 999.

## Demo data

Seed one demo street, "Elm Street (demo)", with about 12 households at nearby coordinates. Give them a mix of statuses, including two priority households that haven't checked in. Label all of it as demo data.

Add a **Reset demo** button on the coordinator page for the demo street only.

## Design

- Calm, trustworthy and wintry. Use a light background, deep blue and a warm amber accent for alerts.
- Works well on a phone and on a laptop.
- Accessible: keyboard navigation, visible focus, readable contrast, and status shown with text and icons as well as colour.
- Loading, empty and error states on every page.

## Quality

- Run the build and fix all errors.
- Add a few tests for the status logic and sorting.
- Write a README with what Winter Watch does, how to run it, the environment variables, the demo steps, and a section listing the tools and AI tools used.
- Write `docs/DEMO-SCRIPT.md` with a 3 to 5 minute demo script:
  1. The problem: during winter emergencies, vulnerable neighbours can be missed.
  2. Start a power cut alert.
  3. On a phone, a resident taps **I need help**.
  4. The request appears live on the coordinator's map.
  5. Show who hasn't checked in, including priority households.
  6. A volunteer takes the visit and marks it visited.
  7. Close with who it helps.
- Write `docs/SUBMISSION.md` with a draft Devpost description covering what it does, how it was built, what was learned, and which tools and AI tools were used.

## Rules

- Save all work to the GitHub repo `Riyu-D1/winter-watch`, on a branch, and open a pull request into `main`. Don't merge it.
- Don't use paid services.
- Don't invent users, usage numbers or testimonials.
- Don't submit anything to Devpost or post publicly.
- When finished, report the pull request link, how to run it, and anything that still needs setting up, such as Supabase keys or deployment.
