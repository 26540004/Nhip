-- Web Push (VAPID) keys made by the server itself: on its first run push-dispatch creates a P-256
-- key pair, keeps the private key in Vault and publishes the public key (public by design) in
-- app_config, where the app reads it before subscribing. No key ever passes through a person,
-- a chat or the web build. VAPID_* function secrets, when set, still take precedence.
alter table public.app_config add column if not exists vapid_public text;
-- Users keep read access to app_config (grant select from migration 015) but cannot write this column.

-- The first pair wins: two runs at the same moment both get the stored public key back.
create or replace function public.store_vapid_keys(p_public text, p_private text) returns text
language plpgsql security definer set search_path = '' as $$
declare existing text;
begin
  select c.vapid_public into existing from public.app_config c where c.id = 1 for update;
  if existing is not null then
    return existing;
  end if;
  delete from vault.secrets where name = 'vapid_private';
  perform vault.create_secret(p_private, 'vapid_private', 'Web Push VAPID private key (push-dispatch)');
  update public.app_config set vapid_public = p_public where id = 1;
  return p_public;
end $$;

create or replace function public.read_vapid_keys() returns table (public_key text, private_key text)
language sql stable security definer set search_path = '' as $$
  select c.vapid_public, s.decrypted_secret
    from public.app_config c
    join vault.decrypted_secrets s on s.name = 'vapid_private'
   where c.id = 1 and c.vapid_public is not null
   limit 1;
$$;

revoke execute on function public.store_vapid_keys(text, text) from public, anon, authenticated;
revoke execute on function public.read_vapid_keys() from public, anon, authenticated;
grant execute on function public.store_vapid_keys(text, text) to service_role;
grant execute on function public.read_vapid_keys() to service_role;
