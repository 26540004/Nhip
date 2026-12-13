-- Each person's own Gemini key (Cài đặt › AI › Khoá AI của bạn). Additive only.
--
-- The key itself lives only in Vault, written and read by the Edge Functions (service role).
-- user_ai_keys keeps what the app may show: the provider, the last 4 characters and when the
-- key was checked. app_config.ai_shared (admins only) decides whether people without a key of
-- their own may use the project's key (GEMINI_API_KEY); by default they may not.

create table public.user_ai_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null default 'gemini' check (provider in ('gemini')),
  last4 text not null check (last4 ~ '^[A-Za-z0-9_.-]{4}$'),
  secret_id uuid not null,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.user_ai_keys enable row level security;
alter table public.user_ai_keys force row level security;
create policy user_ai_keys_select on public.user_ai_keys for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.user_ai_keys from anon, authenticated;
-- The Vault id stays hidden; writes go through the functions below only.
grant select (user_id, provider, last4, checked_at, created_at) on public.user_ai_keys to authenticated;

create or replace function public.store_user_ai_key(p_user uuid, p_key text, p_last4 text) returns void
language plpgsql security definer set search_path = '' as $$
declare existing uuid;
begin
  select k.secret_id into existing from public.user_ai_keys k where k.user_id = p_user;
  if existing is not null then
    perform vault.update_secret(existing, p_key);
    update public.user_ai_keys set last4 = p_last4, checked_at = now() where user_id = p_user;
  else
    insert into public.user_ai_keys (user_id, last4, secret_id)
    values (p_user, p_last4, vault.create_secret(p_key, 'ai_key_' || p_user::text, 'Gemini key of a Nhịp user'));
  end if;
end $$;

create or replace function public.read_user_ai_key(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret
    from public.user_ai_keys k
    join vault.decrypted_secrets s on s.id = k.secret_id
   where k.user_id = p_user;
$$;

-- The trigger below removes the Vault secret with the row.
create or replace function public.delete_user_ai_key(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.user_ai_keys where user_id = p_user;
$$;

revoke execute on function public.store_user_ai_key(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.read_user_ai_key(uuid) from public, anon, authenticated;
revoke execute on function public.delete_user_ai_key(uuid) from public, anon, authenticated;
grant execute on function public.store_user_ai_key(uuid, text, text) to service_role;
grant execute on function public.read_user_ai_key(uuid) to service_role;
grant execute on function public.delete_user_ai_key(uuid) to service_role;

-- Leaving Nhịp removes the key from Vault too (the row goes with auth.users).
create or replace function public.user_ai_keys_purge_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end $$;
revoke execute on function public.user_ai_keys_purge_secret() from public, anon, authenticated;
create trigger user_ai_keys_purge_secret after delete on public.user_ai_keys
  for each row execute function public.user_ai_keys_purge_secret();

-- One row of app-wide settings that only admins change.
create table public.app_config (
  id smallint primary key default 1 check (id = 1),
  ai_shared boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_config (id) values (1) on conflict (id) do nothing;
alter table public.app_config enable row level security;
alter table public.app_config force row level security;
create policy app_config_select on public.app_config for select to authenticated using (true);
create policy app_config_update_admin on public.app_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to authenticated;
grant update (ai_shared) on public.app_config to authenticated;

-- May this user call AI with the project's key? Admins always; others when ai_shared is on.
create or replace function public.may_use_shared_ai(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = p_user)
      or coalesce((select c.ai_shared from public.app_config c where c.id = 1), false);
$$;
revoke execute on function public.may_use_shared_ai(uuid) from public, anon, authenticated;
grant execute on function public.may_use_shared_ai(uuid) to service_role;
