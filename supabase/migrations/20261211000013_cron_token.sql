-- Scheduled jobs → Edge Functions without copying the service_role key anywhere.
-- A random token is created here, inside Vault. Jobs send it in `x-nhip-cron` together with the
-- public anon key (the platform wants a JWT in Authorization), and the functions ask the
-- database whether the token matches (check_cron_token, service role only).
-- Setup then only needs two PUBLIC values in Vault (README "Cron"): project_url and anon_key.
-- A service_role_key stored in Vault the old way keeps working and takes precedence.

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cron_token') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'cron_token',
      'Nhịp: scheduled jobs → Edge Functions'
    );
  end if;
end $$;

create or replace function public.check_cron_token(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_token) >= 32, false) and exists (
    select 1 from vault.decrypted_secrets where name = 'cron_token' and decrypted_secret = p_token
  );
$$;
revoke execute on function public.check_cron_token(text) from public, anon, authenticated;
grant execute on function public.check_cron_token(text) to service_role;

create or replace function public.invoke_edge_function(fn text, body jsonb default '{}'::jsonb) returns bigint
language plpgsql security definer set search_path = public, extensions, vault as $$
declare
  base text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  service text := (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key');
  anon text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
  token text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_token');
  hdrs jsonb;
begin
  if base is null then
    raise warning 'invoke_edge_function: project_url missing in Vault';
    return null;
  end if;
  if service is not null then
    hdrs := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || service);
  elsif anon is not null and token is not null then
    hdrs := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || anon, 'x-nhip-cron', token);
  else
    raise warning 'invoke_edge_function: anon_key missing in Vault';
    return null;
  end if;
  return net.http_post(
    url := base || '/functions/v1/' || fn,
    headers := hdrs,
    body := body,
    timeout_milliseconds := 30000
  );
end $$;
revoke execute on function public.invoke_edge_function(text, jsonb) from public, anon, authenticated;
