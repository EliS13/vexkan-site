-- Photographs changed from vexkan.ca/admin/photos.
--
-- One row per place on the site whose photographs have been changed. A place
-- with no row shows the originals in src/content/club/photos.ts, so putting
-- those back is deleting the row.

create table if not exists public.site_photos (
  slot       text        primary key,
  -- [{"src": "/site-photos/<id>.jpg", "alt": "...", "caption": "..."}]
  photos     jsonb       not null check (jsonb_typeof(photos) = 'array'),
  updated_at timestamptz not null default now()
);

-- No policies, deliberately, the same as the kiosk tables: the site's server
-- routes use the service role, and the public anon key can touch nothing.
alter table public.site_photos enable row level security;

-- Private: the site reads the files itself and serves them, so a photograph
-- that is taken down is not still at a public link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', false, 4194304, array['image/jpeg'])
on conflict (id) do nothing;

-- The API caches the list of tables. Without this a new one can 404 for a while.
notify pgrst, 'reload schema';
