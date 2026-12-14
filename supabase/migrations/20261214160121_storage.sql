-- =============================================================================
-- BETWEEN US — 0007 Media storage
--
-- Two private buckets with server-enforced type and size limits:
--   images — photos for chat, life updates and avatars (10 MB)
--   voice  — voice messages and voice notes (15 MB)
--
-- Object paths: <space_id>/<uploader_id>/<area>/<uuid>.<ext>
--   * read:   members of <space_id> only (served through signed URLs)
--   * upload: only into your own <uploader_id> folder of your own space
--   * delete: only your own objects
--   * update/overwrite: not allowed (uploads are immutable)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('images', 'images', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']),
  ('voice', 'voice', false, 15728640,
   array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "between-us media: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('images', 'voice')
    and private.is_space_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "between-us media: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('images', 'voice')
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.is_space_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "between-us media: delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('images', 'voice')
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
