-- Audio retention fix: expired audio (14 days after the transcript) must be deleted even when
-- nothing is waiting to be transcribed. The transcribe-audio cron (which also purges expired
-- audio) now also runs when an expiry has passed. Same job name → pg_cron updates the job.
select cron.schedule('nhip-transcribe', '* * * * *', $$
  select public.invoke_edge_function('transcribe-audio', '{"mode":"cron"}')
   where exists (
     select 1 from public.audio_segments
      where uploaded and transcript_status in ('pending', 'processing') and next_attempt_at <= now()
   ) or exists (
     select 1 from public.attachments
      where type = 'audio' and transcript_status = 'processing' and updated_at > now() - interval '2 days'
   ) or exists (
     select 1 from public.attachments
      where type = 'audio' and audio_deleted_at is null and audio_expires_at <= now()
   )
$$);
