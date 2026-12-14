-- Covering indexes for foreign keys (Supabase performance advisor, lint 0001): deletes that
-- cascade or clear these columns, and joins on them, stay index lookups as the data grows.
create index if not exists audio_segments_user_fk_idx on public.audio_segments (user_id);
create index if not exists class_sessions_collection_idx on public.class_sessions (collection_id);
create index if not exists notes_collection_idx on public.notes (collection_id);
create index if not exists schedule_exceptions_class_session_idx on public.schedule_exceptions (class_session_id);
create index if not exists task_blocks_proposal_idx on public.task_blocks (proposal_id);
create index if not exists tasks_source_note_idx on public.tasks (source_note_id);
create index if not exists vocab_entries_collection_idx on public.vocab_entries (collection_id);
