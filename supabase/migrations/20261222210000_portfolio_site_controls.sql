-- Portfolio site controls: themes, feature switches, avatar intro and project AI ads.
-- Run it in the Supabase SQL editor. It only adds new objects (all named portfolio_*)
-- because this database is shared with other apps, and it is safe to run again.
begin;

-- -----------------------------------------------------------------------------
-- 1. Settings: one row per group ('visibility', 'theme', 'avatar')
-- -----------------------------------------------------------------------------
create table if not exists public.portfolio_settings (
  key text primary key check (key in ('visibility', 'theme', 'avatar')),
  value jsonb not null default '{}'::jsonb check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.portfolio_settings enable row level security;
grant select on public.portfolio_settings to anon, authenticated;
grant insert, update on public.portfolio_settings to authenticated;

drop policy if exists "portfolio_settings_read" on public.portfolio_settings;
create policy "portfolio_settings_read" on public.portfolio_settings
  for select to anon, authenticated using (true);
drop policy if exists "portfolio_settings_admin_insert" on public.portfolio_settings;
create policy "portfolio_settings_admin_insert" on public.portfolio_settings
  for insert to authenticated with check ((select public.cp_is_platform_admin()));
drop policy if exists "portfolio_settings_admin_update" on public.portfolio_settings;
create policy "portfolio_settings_admin_update" on public.portfolio_settings
  for update to authenticated
  using ((select public.cp_is_platform_admin()))
  with check ((select public.cp_is_platform_admin()));

-- -----------------------------------------------------------------------------
-- 2. AI ads attached to a project
-- -----------------------------------------------------------------------------
create table if not exists public.portfolio_project_ads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  caption text check (caption is null or length(caption) <= 400),
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  media_url text not null check (media_url ~ '^(https://|/)'),
  poster_url text check (poster_url is null or poster_url ~ '^(https://|/)'),
  link_url text check (link_url is null or link_url ~ '^https?://'),
  link_label text check (link_label is null or length(link_label) <= 40),
  active boolean not null default true,
  display_order integer not null default 1,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists portfolio_project_ads_project_idx
  on public.portfolio_project_ads (project_id, display_order);
alter table public.portfolio_project_ads enable row level security;
grant select on public.portfolio_project_ads to anon, authenticated;
grant insert, update, delete on public.portfolio_project_ads to authenticated;

-- Visitors only ever receive ads that are switched on and inside their dates.
drop policy if exists "portfolio_ads_public_read" on public.portfolio_project_ads;
create policy "portfolio_ads_public_read" on public.portfolio_project_ads
  for select to anon, authenticated
  using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists "portfolio_ads_admin_all" on public.portfolio_project_ads;
create policy "portfolio_ads_admin_all" on public.portfolio_project_ads
  for all to authenticated
  using ((select public.cp_is_platform_admin()))
  with check ((select public.cp_is_platform_admin()));

-- -----------------------------------------------------------------------------
-- 3. AI Content page: videos that loop on /ai-content
-- -----------------------------------------------------------------------------
create table if not exists public.portfolio_ai_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 120),
  caption text check (caption is null or length(caption) <= 400),
  video_url text not null check (video_url ~ '^(https://|/)'),
  poster_url text check (poster_url is null or poster_url ~ '^(https://|/)'),
  aspect_ratio numeric check (aspect_ratio is null or aspect_ratio between 0.1 and 10),
  active boolean not null default true,
  display_order integer not null default 1,
  created_at timestamptz not null default now()
);
alter table public.portfolio_ai_videos enable row level security;
grant select on public.portfolio_ai_videos to anon, authenticated;
grant insert, update, delete on public.portfolio_ai_videos to authenticated;

drop policy if exists "portfolio_ai_videos_public_read" on public.portfolio_ai_videos;
create policy "portfolio_ai_videos_public_read" on public.portfolio_ai_videos
  for select to anon, authenticated using (active);
drop policy if exists "portfolio_ai_videos_admin_all" on public.portfolio_ai_videos;
create policy "portfolio_ai_videos_admin_all" on public.portfolio_ai_videos
  for all to authenticated
  using ((select public.cp_is_platform_admin()))
  with check ((select public.cp_is_platform_admin()));

-- -----------------------------------------------------------------------------
-- 4. Uploads: avatar pictures, voice recordings, talking clips, ad media, AI videos
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 52428800, array[
  'image/png', 'image/webp', 'image/jpeg', 'image/avif',
  'video/mp4', 'video/webm',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'
])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio_media_admin_select" on storage.objects;
create policy "portfolio_media_admin_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-media' and (select public.cp_is_platform_admin()));
drop policy if exists "portfolio_media_admin_insert" on storage.objects;
create policy "portfolio_media_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-media' and (select public.cp_is_platform_admin()));
drop policy if exists "portfolio_media_admin_delete" on storage.objects;
create policy "portfolio_media_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-media' and (select public.cp_is_platform_admin()));

commit;

notify pgrst, 'reload schema';
