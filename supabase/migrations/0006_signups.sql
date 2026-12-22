-- Workshop and program sign-ups from vexkan.ca.
--
-- This holds children's names and their parents' contact details, so it keeps
-- the minimum needed to reply: no birthdates, home addresses or medical
-- information.
--
-- It replaces public.registrations from 0002, which was written to from the
-- browser. That table is left alone in case it holds anything.

create table if not exists public.signups (
  id             uuid        primary key,
  created_at     timestamptz not null default now(),
  kind           text        not null check (kind in ('workshop', 'program')),
  slug           text        not null,
  student_first  text        not null,
  student_last   text        not null,
  student_grade  text        not null,
  guardian_name  text        not null,
  guardian_email text        not null,
  guardian_phone text        not null,
  notes          text        not null default '',
  status         text        not null default 'new'
                 check (status in ('new', 'contacted', 'enrolled', 'withdrawn')),
  -- Null until the club has been emailed about it.
  emailed_at     timestamptz
);

create index if not exists signups_target_idx on public.signups (kind, slug, created_at);

-- No policies, deliberately, the same as the kiosk tables: the site's server
-- routes use the service role, and the public anon key can touch nothing.
alter table public.signups enable row level security;

-- The API caches the list of tables. Without this a new one can 404 for a while.
notify pgrst, 'reload schema';
