-- Table privileges for the API roles. Additive only.
--
-- New Supabase projects no longer give anon/authenticated/service_role read or write rights on
-- tables created in public (their default is only TRUNCATE, REFERENCES, TRIGGER, MAINTAIN). The
-- earlier migrations were written for the classic default (ALL, then trimmed with revokes), so on
-- a new project every app query and every Edge Function query failed with "permission denied".
-- This grants exactly what those migrations intended; RLS still limits every row to its owner.

-- Tables the user fully owns (002).
grant select, insert, update, delete on
  public.collections, public.notes, public.tasks, public.task_blocks,
  public.work_hours, public.class_sessions, public.schedule_exceptions, public.study_windows,
  public.capacity_settings, public.reminder_settings, public.push_tokens
  to authenticated;

-- Updates (and audio segment inserts) stay limited to the columns granted in 002/005.
grant select, insert, delete on public.attachments to authenticated;
grant select, delete on public.audio_segments to authenticated;
grant select on public.profiles, public.ai_proposals, public.busy_cache, public.notification_log to authenticated;
-- google_connections keeps its column-level select/update (002): the Vault secret id stays hidden.
-- app_admins, error_reports and error_report_budget stay server-only (008).

-- Edge Functions and cron use the service role: it bypasses RLS but still needs privileges.
grant select, insert, update, delete on all tables in schema public to service_role;

-- Future tables get the default these migrations assume. anon still gets nothing, and every new
-- table must enable RLS with owner-only policies (CLAUDE.md).
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to authenticated, service_role;
