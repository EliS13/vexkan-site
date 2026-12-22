-- Live tournament results at vexkan.ca/live.
--
-- One row per match that has started or finished. A match with no row is
-- upcoming, so clearing a score is deleting its row. Team numbers, times and
-- the schedule live in src/content/club/liveEvent.ts, and every standing and
-- stat is worked out from these rows when they are read.

create table if not exists public.live_matches (
  match  smallint primary key check (match between 1 and 15),
  status text     not null check (status in ('playing', 'final')),
  -- {"bags": {"top": 1, "middle": 2, "bottom": 3, "floor": 4}} or {"total": 37}
  red    jsonb,
  blue   jsonb,
  check (status = 'playing' or (red is not null and blue is not null))
);

-- Only one match can be on the field.
create unique index if not exists live_matches_one_playing_idx
  on public.live_matches (status)
  where status = 'playing';

-- No policies, deliberately, the same as the kiosk tables: the site's server
-- routes use the service role, and the public anon key can touch nothing.
alter table public.live_matches enable row level security;

-- The API caches the list of tables. Without this a new one can 404 for a while.
notify pgrst, 'reload schema';
