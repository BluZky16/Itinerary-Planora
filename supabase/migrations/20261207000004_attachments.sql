-- v2: file attachments (tickets, bookings) per trip, in a private Storage bucket.
-- Files live at attachments/<trip_id>/<name>. Everyone on the trip can list, open, upload and delete them.
-- shortcut: files are not removed when their trip is deleted (nobody can open them any more, since
-- can_use_trip is false); add a cleanup (Edge Function or cron) if storage use grows.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'text/plain']);

-- The trip a file belongs to is its first folder; anything that is not a uuid gives no access.
create function public.can_use_attachment(p_name text) returns boolean
language sql stable set search_path = '' as $$
  select case
    when (storage.foldername(p_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.can_use_trip(((storage.foldername(p_name))[1])::uuid)
    else false
  end;
$$;
revoke execute on function public.can_use_attachment(text) from public, anon;
grant execute on function public.can_use_attachment(text) to authenticated;

create policy "attachments: read on my trips" on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments' and public.can_use_attachment(name));

create policy "attachments: upload to my trips" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attachments' and public.can_use_attachment(name));

create policy "attachments: delete on my trips" on storage.objects
  for delete to authenticated
  using (bucket_id = 'attachments' and public.can_use_attachment(name));
