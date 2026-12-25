-- How many questions the AI coach has answered each day, so a busy day cannot
-- run up the bill. A date and a number: nothing about who asked, or what.

create table if not exists public.coach_usage (
  day       date    primary key,
  questions integer not null default 0
);

-- No policies, deliberately, the same as the other tables: the site's server
-- routes use the service role, and the public anon key can touch nothing.
alter table public.coach_usage enable row level security;

-- Takes one of the day's questions. True when there was one left, null when not.
-- One statement, so two questions arriving together cannot both take the last.
create or replace function public.count_coach_question(p_day date, p_limit integer)
returns boolean
language sql
set search_path = ''
as $$
  insert into public.coach_usage as u (day, questions)
  values (p_day, 1)
  on conflict (day) do update
    set questions = u.questions + 1
    where u.questions < p_limit
  returning true;
$$;

-- Functions are open to everyone unless told otherwise. Without this, anyone
-- with the public key could use up the day's questions.
revoke execute on function public.count_coach_question(date, integer) from public, anon, authenticated;
grant execute on function public.count_coach_question(date, integer) to service_role;

notify pgrst, 'reload schema';
