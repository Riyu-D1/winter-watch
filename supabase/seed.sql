-- Winter Watch — demo street seed
-- Everything here is fictional sample data. Safe to run after the migration.
-- Running it again replaces the demo street with a fresh copy.

delete from public.streets where join_code = 'ELM-DEMO';

-- The demo coordinator PIN is 123456. Only its salted hash is stored here.
insert into public.streets (id, name, join_code, area, is_demo, coordinator_pin_hash, created_at)
values ('demo-street', 'Elm Street (demo)', 'ELM-DEMO', 'Northfield (demo area)', true, 'pbkdf2$100000$9f2c1a7b4e6d8c0f3a5b7d9e1c2f4a6b$a25e3b8f59ca33fc7e02e60480050838b4078c678003e280d011c5364b09f12e', now() - interval '24 hours');

insert into public.households (id, street_id, display_name, address_label, lat, lng, priority, notes, created_at)
values
  ('demo-h01', 'demo-street', 'Ada Whitfield', '1 Elm Street', 51.53678, -0.10398, true,  'Lives alone. Likes a knock and a quick chat.', now() - interval '20 hours'),
  ('demo-h02', 'demo-street', 'Bernard Okafor', '3 Elm Street', 51.53692, -0.10355, false, '', now() - interval '20 hours'),
  ('demo-h03', 'demo-street', 'Priya Shah', '5 Elm Street', 51.53704, -0.10312, false, 'Hard of hearing. Please knock loudly.', now() - interval '20 hours'),
  ('demo-h04', 'demo-street', 'Tom & Jean Ellis', '8 Elm Street', 51.53694, -0.10260, true, 'Both in their 80s. No family nearby.', now() - interval '20 hours'),
  ('demo-h05', 'demo-street', 'Marcus Green', '10 Elm Street', 51.53658, -0.10222, false, '', now() - interval '20 hours'),
  ('demo-h06', 'demo-street', 'Sofia Alvarez', '12 Elm Street', 51.53630, -0.10380, false, 'Young children at home.', now() - interval '20 hours'),
  ('demo-h07', 'demo-street', 'Kenji Watanabe', '15 Elm Street', 51.53605, -0.10332, false, '', now() - interval '20 hours'),
  ('demo-h08', 'demo-street', 'Doreen Price', '17 Elm Street', 51.53586, -0.10292, true, 'Oxygen concentrator at home. Check first if the power goes out.', now() - interval '20 hours'),
  ('demo-h09', 'demo-street', 'Leah Brennan', '20 Elm Street', 51.53600, -0.10238, false, '', now() - interval '20 hours'),
  ('demo-h10', 'demo-street', 'Omar Haddad', '22 Elm Street', 51.53602, -0.10298, false, '', now() - interval '20 hours'),
  ('demo-h11', 'demo-street', 'Grace Lin', '24 Elm Street', 51.53538, -0.10258, false, '', now() - interval '20 hours'),
  ('demo-h12', 'demo-street', 'Frank Dobson', '26 Elm Street', 51.53550, -0.10368, false, '', now() - interval '20 hours');

insert into public.check_ins (id, household_id, status, needs, message, created_at)
values
  ('demo-c-demo-h01', 'demo-h01', 'safe', '{}'::text[], '', now() - interval '46 minutes'),
  ('demo-c-demo-h03', 'demo-h03', 'needs_help', array['medicine', 'welfare_visit']::text[],
    'My repeat prescription is waiting at the pharmacy and I can''t get there in the snow.', now() - interval '18 minutes'),
  ('demo-c-demo-h05', 'demo-h05', 'safe', '{}'::text[], '', now() - interval '31 minutes'),
  ('demo-c-demo-h06', 'demo-h06', 'needs_help', array['food', 'heating']::text[],
    'The heating has been off since this morning and we are running low on food.', now() - interval '11 minutes'),
  ('demo-c-demo-h07', 'demo-h07', 'safe', '{}'::text[], '', now() - interval '24 minutes'),
  ('demo-c-demo-h10', 'demo-h10', 'safe', '{}'::text[], '', now() - interval '39 minutes'),
  ('demo-c-demo-h11', 'demo-h11', 'needs_help', array['lift']::text[],
    'Hospital appointment at 3pm and my usual lift has been cancelled.', now() - interval '6 minutes');

insert into public.visits (id, household_id, volunteer_name, status, note, updated_at)
values
  ('demo-v-demo-h06', 'demo-h06', 'Jo (demo volunteer)', 'visited', 'Dropped off soup, bread and two blankets.', now() - interval '4 minutes'),
  ('demo-v-demo-h11', 'demo-h11', 'Sam (demo volunteer)', 'assigned', '', now() - interval '3 minutes');
