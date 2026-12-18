-- Winter Watch — initial schema
--
-- Security model: default-deny row-level security on every table.
-- There are no anon or authenticated policies. The browser never talks to
-- Postgres directly; Next.js route handlers validate requests, enforce street
-- ownership, and use the server-only service role key. Rows still belong to a
-- specific street, so a valid join code can only affect its own street.
--
-- Realtime: check_ins and visits are added to the supabase_realtime publication
-- as required. The app sends a lightweight Broadcast "refresh" signal after each
-- validated write and then re-fetches through the API, so Realtime never needs
-- to expose private rows to anonymous subscribers.

create table if not exists public.streets (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 2 and 60),
  join_code text not null unique check (join_code ~ '^[A-Z0-9][A-Z0-9-]{2,23}$'),
  area text not null check (char_length(area) between 2 and 60),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.households (
  id text primary key default gen_random_uuid()::text,
  street_id text not null references public.streets (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  address_label text not null default '' check (char_length(address_label) <= 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  priority boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.check_ins (
  id text primary key default gen_random_uuid()::text,
  household_id text not null references public.households (id) on delete cascade,
  status text not null check (status in ('safe', 'needs_help')),
  needs text[] not null default '{}'::text[]
    check (needs <@ array['heating', 'food', 'medicine', 'lift', 'welfare_visit']::text[]),
  message text not null default '' check (char_length(message) <= 500),
  created_at timestamptz not null default now(),
  constraint check_ins_safe_has_no_request check (
    status = 'needs_help' or (cardinality(needs) = 0 and message = '')
  ),
  constraint check_ins_help_lists_a_need check (
    status = 'safe' or cardinality(needs) > 0
  )
);

create table if not exists public.alerts (
  id text primary key default gen_random_uuid()::text,
  street_id text not null references public.streets (id) on delete cascade,
  kind text not null check (kind in ('cold_snap', 'snow', 'power_cut')),
  message text not null check (char_length(message) between 1 and 160),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint alerts_end_after_start check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.visits (
  id text primary key default gen_random_uuid()::text,
  household_id text not null references public.households (id) on delete cascade,
  volunteer_name text not null check (char_length(volunteer_name) between 1 and 60),
  status text not null check (status in ('assigned', 'visited')),
  note text not null default '' check (char_length(note) <= 300),
  updated_at timestamptz not null default now()
);

create index if not exists households_street_id_idx on public.households (street_id);
create index if not exists check_ins_household_created_idx on public.check_ins (household_id, created_at desc);
create index if not exists alerts_street_started_idx on public.alerts (street_id, started_at desc);
create index if not exists visits_household_updated_idx on public.visits (household_id, updated_at desc);

-- Row-level security: enabled on every table, with no public policies.
alter table public.streets enable row level security;
alter table public.households enable row level security;
alter table public.check_ins enable row level security;
alter table public.alerts enable row level security;
alter table public.visits enable row level security;

-- Do not rely on default grants: the public API roles get no table access.
revoke all on table public.streets from anon, authenticated;
revoke all on table public.households from anon, authenticated;
revoke all on table public.check_ins from anon, authenticated;
revoke all on table public.alerts from anon, authenticated;
revoke all on table public.visits from anon, authenticated;

-- The service role is used only by trusted Next.js route handlers.
grant select, insert, update, delete on table public.streets to service_role;
grant select, insert, update, delete on table public.households to service_role;
grant select, insert, update, delete on table public.check_ins to service_role;
grant select, insert, update, delete on table public.alerts to service_role;
grant select, insert, update, delete on table public.visits to service_role;

-- Supabase Realtime: stream changes for check-ins and visits.
alter publication supabase_realtime add table public.check_ins;
alter publication supabase_realtime add table public.visits;
