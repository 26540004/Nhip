-- Security advisor fixes. Additive only.

-- Trigger functions are never called directly. PostgreSQL checks EXECUTE when a trigger is
-- created, not when it fires, so revoking it keeps every trigger working while taking the
-- SECURITY DEFINER functions off the public RPC surface (/rest/v1/rpc/...).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.check_attachment_owner() from public, anon, authenticated;
revoke execute on function public.delete_owned_attachments() from public, anon, authenticated;
revoke execute on function public.enforce_same_owner() from public, anon, authenticated;
revoke execute on function public.audio_segment_guard() from public, anon, authenticated;
revoke execute on function public.trim_ai_corrections() from public, anon, authenticated;

-- Fixed search_path (the body only calls now(), which always resolves from pg_catalog).
alter function public.set_updated_at() set search_path = '';
