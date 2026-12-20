-- Winter Watch — coordinator PIN
--
-- Coordinator actions (alerts, priority toggles, reassigning visits, unlocking
-- full notes and exact coordinates) require a 6-digit PIN. Only a salted
-- PBKDF2-SHA-256 hash is stored here, in the form
--   pbkdf2$<iterations>$<32-hex salt>$<64-hex hash>
-- The plain PIN is shown to the coordinator once, when the street is created,
-- and is never stored or returned again.
--
-- Streets created before this migration have no PIN on record and stay locked
-- for coordinator changes (the API answers 403 street_locked) until a new
-- street is created.

alter table public.streets add column if not exists coordinator_pin_hash text;

alter table public.streets
  drop constraint if exists streets_coordinator_pin_hash_format;
alter table public.streets
  add constraint streets_coordinator_pin_hash_format
  check (coordinator_pin_hash is null or coordinator_pin_hash ~ '^pbkdf2\$[0-9]+\$[0-9a-f]{32}\$[0-9a-f]{64}$');

comment on column public.streets.coordinator_pin_hash is
  'Salted PBKDF2-SHA-256 hash of the 6-digit coordinator PIN. NULL means coordinator changes are locked.';
