-- Web Push for the installed web app (iPhone Home Screen, desktop Chrome/Edge). Additive only.

create table public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 32),
  user_agent text check (char_length(user_agent) <= 200),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index web_push_subscriptions_user_idx on public.web_push_subscriptions (user_id);

alter table public.web_push_subscriptions enable row level security;
alter table public.web_push_subscriptions force row level security;
create policy web_push_select_own on public.web_push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy web_push_insert_own on public.web_push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy web_push_update_own on public.web_push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy web_push_delete_own on public.web_push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.web_push_subscriptions from anon;
grant select, insert, update, delete on public.web_push_subscriptions to authenticated;

-- The web app has no local notifications, so "starting soon" reminders come from the server.
alter table public.notification_log drop constraint notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('morning_brief', 'evening_review', 'deadline', 'block_start'));
