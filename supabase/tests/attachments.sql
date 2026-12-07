-- v2 test. Run in the Supabase SQL editor after 20261207000004_attachments.sql.
-- A owns a trip, B is a member, C is a stranger. Checks who can see and add files in the attachments bucket.
-- Deleting is checked in the app: Storage blocks direct deletes from storage.objects in SQL.
-- Shows one row "attachments tests passed" on success; any failure raises an error. Rolls everything back.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@files-test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@files-test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@files-test.local');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

insert into public.trips (id, title, start_date, end_date)
  values ('10000000-0000-0000-0000-000000000001', 'Files trip', '2026-12-01', '2026-12-02');
insert into storage.objects (bucket_id, name)
  values ('attachments', '10000000-0000-0000-0000-000000000001/ticket.pdf');

reset role;
insert into public.trip_members (trip_id, user_id)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');

-- B (member) sees A's file and can add one
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from storage.objects where bucket_id = 'attachments') = 1, 'B sees the file';
  insert into storage.objects (bucket_id, name)
    values ('attachments', '10000000-0000-0000-0000-000000000001/hotel.pdf');
  assert (select count(*) from storage.objects where bucket_id = 'attachments') = 2, 'B added a file';
end $$;

-- C (stranger) sees nothing and cannot upload to A's trip or outside a trip folder
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from storage.objects where bucket_id = 'attachments') = 0, 'C must not see files';
  begin
    insert into storage.objects (bucket_id, name)
      values ('attachments', '10000000-0000-0000-0000-000000000001/evil.pdf');
    raise exception 'C uploaded to A trip';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('attachments', 'not-a-trip/evil.pdf');
    raise exception 'C uploaded outside a trip';
  exception when insufficient_privilege then null;
  end;
end $$;

-- signed out: nothing
reset role;
set local role anon;

do $$
begin
  begin
    assert (select count(*) from storage.objects where bucket_id = 'attachments') = 0, 'anon must not see files';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
rollback;
select 'attachments tests passed' as result;
