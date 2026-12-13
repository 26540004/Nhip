-- Góp ý / Báo lỗi from every user (Cài đặt › Góp ý). Additive only.
--
-- The sender and the admins (app_admins) can read a message; only admins change its status.
-- A screenshot lives in the private bucket "feedback" under '<user_id>/<uuid>.<ext>'.
-- Nothing here is logged or sent anywhere else: the admin reads it in the app.

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('idea', 'bug')),
  message text not null check (char_length(btrim(message)) between 1 and 4000),
  screenshot_path text check (
    screenshot_path is null
    or screenshot_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ),
  app_version text check (char_length(app_version) <= 40),
  platform text check (platform in ('web', 'ios', 'android')),
  route text check (char_length(route) <= 120),
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  created_at timestamptz not null default now()
);
create index feedback_created_idx on public.feedback (created_at desc);
create index feedback_user_idx on public.feedback (user_id);

alter table public.feedback enable row level security;
alter table public.feedback force row level security;

create policy feedback_insert on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'new');
create policy feedback_select on public.feedback for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy feedback_update_admin on public.feedback for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy feedback_delete on public.feedback for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.feedback from anon;
revoke update on public.feedback from authenticated;
-- Admins only ever change the status (the policy above limits who).
grant update (status) on public.feedback to authenticated;

-- At most 20 messages a day per person: a slip of the finger, not a flood.
create or replace function public.feedback_daily_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feedback f
      where f.user_id = new.user_id and f.created_at > now() - interval '1 day') >= 20 then
    raise exception 'feedback_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.feedback_daily_limit() from public, anon, authenticated;
create trigger feedback_daily_limit before insert on public.feedback
  for each row execute function public.feedback_daily_limit();

-- Who sent what, for the admin list: the display name from the sign-in profile (never the email).
create or replace function public.feedback_senders()
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name
  from public.profiles p
  where (select public.is_admin())
    and p.id in (select f.user_id from public.feedback f)
$$;
revoke execute on function public.feedback_senders() from public, anon;
grant execute on function public.feedback_senders() to authenticated;

-- Screenshots: private, images only, 5 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy feedback_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'feedback' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy feedback_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'feedback' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
create policy feedback_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'feedback' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
